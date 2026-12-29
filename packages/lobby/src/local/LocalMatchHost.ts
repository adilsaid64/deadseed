import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import type { MatchAddress, MatchHost } from "../MatchHost.ts";

const SERVER_FOLDER = fileURLToPath(new URL("../../../server/", import.meta.url));
const SIGNALS = "/aws/lambda-microvms/runtime/v1/";

interface LocalMatch {
  readonly process: ChildProcess;
  readonly gamePort: number;
  state: "starting" | "ready" | "over";
}

/** Runs each match as its own process on this machine, and starts it the way AWS would. */
export class LocalMatchHost implements MatchHost {
  readonly #matches = new Map<string, LocalMatch>();
  readonly #mostMatches: number;
  /** Matches still finding a port. Counted straight away, so nobody else can take their place. */
  #beingStarted = 0;

  constructor(mostMatches: number) {
    this.#mostMatches = mostMatches;
  }

  async start(startMessage: string): Promise<string | undefined> {
    if (this.#matches.size + this.#beingStarted >= this.#mostMatches) return undefined;
    this.#beingStarted++;
    try {
      return await this.#launch(startMessage);
    } finally {
      this.#beingStarted--;
    }
  }

  async #launch(startMessage: string): Promise<string> {
    const [gamePort, lifecyclePort] = [await findFreePort(), await findFreePort()];
    const child = spawn(process.execPath, ["--import", "tsx", "src/main.ts"], {
      cwd: SERVER_FOLDER,
      env: { ...process.env, PORT: String(gamePort), LIFECYCLE_PORT: String(lifecyclePort) },
      stdio: ["ignore", "inherit", "inherit"],
    });
    const match: LocalMatch = { process: child, gamePort, state: "starting" };
    const matchId = randomUUID();
    this.#matches.set(matchId, match);
    child.once("exit", () => {
      match.state = "over";
      this.#matches.delete(matchId);
    });
    this.#run(match, matchId, lifecyclePort, startMessage).catch((error: unknown) => {
      console.error("A match failed to start", error);
      child.kill();
    });
    return matchId;
  }

  async state(matchId: string): Promise<LocalMatch["state"]> {
    return this.#matches.get(matchId)?.state ?? "over";
  }

  async reach(matchId: string): Promise<MatchAddress> {
    const match = this.#matches.get(matchId);
    if (!match) throw new Error("No such match");
    return {
      address: `http://localhost:${match.gamePort}`,
      headers: {},
      // AWS needs a list like this. Sending one locally too keeps that path tested.
      protocols: ["lambda-microvms", "lambda-microvms.port.8080"],
    };
  }

  stopAll(): void {
    for (const match of this.#matches.values()) match.process.kill();
  }

  async #run(match: LocalMatch, id: string, port: number, startMessage: string): Promise<void> {
    const signal = (name: string, body: object): Promise<Response> =>
      fetch(`http://localhost:${port}${SIGNALS}${name}`, {
        method: "POST",
        body: JSON.stringify(body),
      });

    const giveUpAt = Date.now() + 20_000;
    while (!(await signal("ready", {}).catch(() => undefined))?.ok) {
      if (Date.now() > giveUpAt || match.state === "over") throw new Error("It never got ready");
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const response = await signal("run", { microvmId: id, runHookPayload: startMessage });
    if (!response.ok) throw new Error(`It refused to run (${response.status})`);
    match.state = "ready";
  }
}

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => {
        if (address && typeof address === "object") resolve(address.port);
        else reject(new Error("No free port"));
      });
    });
  });
}
