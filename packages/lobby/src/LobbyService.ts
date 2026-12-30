import { randomBytes, randomInt } from "node:crypto";
import type { StartMessage } from "@deadseed/server/start-message";
import { signTicket } from "@deadseed/server/ticket";
import type { CreateReply, JoinReply, Seat } from "@deadseed/shared/lobby";
import type { LobbyStore } from "./LobbyStore.ts";
import type { MatchAddress, MatchHost } from "./MatchHost.ts";

/** No 0, O, 1, I or L, which are easy to mix up when read aloud. */
const CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 5;
const CODE_TRIES = 5;
const SEAT_TRIES = 5;

interface Settings {
  readonly host: MatchHost;
  readonly store: LobbyStore;
  /** The wait before the first retry. It doubles each time. */
  readonly retryDelayMs?: number;
}

/** Creates lobbies and lets players into their matches. Knows nothing about where matches run. */
export class LobbyService {
  readonly #settings: Settings;

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  async create(owner?: string): Promise<CreateReply> {
    const ticketSecret = randomBytes(32).toString("base64url");
    const lobby = await this.#addLobby(owner, ticketSecret);
    if (lobby.status !== "created") return lobby;

    try {
      await this.#startMatch(lobby.code, ticketSecret);
    } catch (error) {
      await this.#settings.store.remove(lobby.code);
      throw error;
    }
    return lobby;
  }

  async #startMatch(code: string, ticketSecret: string): Promise<void> {
    const { host, store } = this.#settings;
    const matchId = await host.start(JSON.stringify({ ticketSecret } satisfies StartMessage));
    try {
      await store.setMatch(code, matchId);
    } catch (error) {
      // Nobody could ever find this match, and it would keep running without counting as a place.
      await host.stop(matchId);
      throw error;
    }
  }

  /** Comes before starting the match, so nothing is ever started that the limits don't allow. */
  async #addLobby(owner: string | undefined, ticketSecret: string): Promise<CreateReply> {
    let hasTidied = false;
    for (let attempt = 0; attempt < CODE_TRIES; attempt++) {
      const code = makeCode();
      const result = await this.#settings.store.add({ code, owner, ticketSecret });
      if (result.status === "added") return { status: "created", code };
      if (result.status === "code-taken") continue;
      if (hasTidied || !(await this.#removeFinished())) return result;
      hasTidied = true;
    }
    throw new Error("Couldn't find an unused code");
  }

  /** Matches end on their own. Their places are only needed back once someone is refused one. */
  async #removeFinished(): Promise<boolean> {
    const { host, store } = this.#settings;
    const removed = await Promise.all(
      (await store.list()).map(async ({ code, matchId }) => {
        if (!matchId || (await host.state(matchId)) !== "over") return false;
        await store.remove(code);
        return true;
      }),
    );
    return removed.includes(true);
  }

  async join(code: string): Promise<JoinReply> {
    const { host, store } = this.#settings;
    const lobby = await store.find(code.trim().toUpperCase());
    if (!lobby) return { status: "not-found" };

    if (!lobby.matchId) return { status: "starting" };
    const state = await host.state(lobby.matchId);
    if (state === "over") return { status: "not-found" };
    if (state === "starting") return { status: "starting" };

    const match = await host.reach(lobby.matchId);
    const seat = await this.#reserveSeat(match, lobby.ticketSecret);
    if (seat === "full") return { status: "full" };
    return { status: "ready", address: match.address, protocols: match.protocols, seat };
  }

  /** MicroVMs sometimes turn requests away when busy or just started, so this tries again. */
  async #reserveSeat(match: MatchAddress, ticketSecret: string): Promise<Seat | "full"> {
    let delay = this.#settings.retryDelayMs ?? 200;
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`${match.address}/matchmake/join/match`, {
        method: "POST",
        headers: { ...match.headers, "content-type": "application/json" },
        body: JSON.stringify({ ticket: signTicket(ticketSecret) }),
        signal: AbortSignal.timeout(5000),
      }).catch(() => undefined);

      if (response?.ok) return (await response.json()) as Seat;
      if (response && !isWorthRetrying(response.status)) {
        const reply = (await response.json().catch(() => ({}))) as { code?: number };
        if (reply.code === NO_ROOM_LEFT) return "full";
        throw new Error(`The match refused a seat (${response.status}, ${reply.code})`);
      }
      if (attempt === SEAT_TRIES) throw new Error("The match didn't answer");
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
}

/** Colyseus's code for finding no match with a free place. */
const NO_ROOM_LEFT = 521;

function isWorthRetrying(status: number): boolean {
  return status === 429 || (status >= 502 && status <= 504);
}

function makeCode(): string {
  return Array.from({ length: CODE_LENGTH }, () =>
    CODE_LETTERS.charAt(randomInt(CODE_LETTERS.length)),
  ).join("");
}
