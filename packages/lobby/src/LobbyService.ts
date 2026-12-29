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

  async create(): Promise<CreateReply> {
    const { host } = this.#settings;
    const startMessage: StartMessage = { ticketSecret: randomBytes(32).toString("base64url") };
    const matchId = await host.start(JSON.stringify(startMessage));
    if (!matchId) return { status: "busy" };
    return { status: "created", code: await this.#saveLobby(matchId, startMessage.ticketSecret) };
  }

  async #saveLobby(matchId: string, ticketSecret: string): Promise<string> {
    for (let attempt = 0; attempt < CODE_TRIES; attempt++) {
      const code = makeCode();
      if (await this.#settings.store.add({ code, matchId, ticketSecret })) return code;
    }
    throw new Error("Couldn't find an unused code");
  }

  async join(code: string): Promise<JoinReply> {
    const { host, store } = this.#settings;
    const lobby = await store.find(code.trim().toUpperCase());
    if (!lobby) return { status: "not-found" };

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
