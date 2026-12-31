import type { StartMessage } from "@deadseed/server/start-message";
import { type Identity, signTicket } from "@deadseed/server/ticket";
import type { JoinReply, PlayReply } from "@deadseed/shared/lobby";
import type { Lobby, LobbyStore } from "./LobbyStore.ts";
import type { MatchHost } from "./MatchHost.ts";
import { MatchRequests } from "./MatchRequests.ts";
import { newLobby } from "./newLobby.ts";
import { pauseAfter } from "./pauseAfter.ts";

const FIND_TRIES = 5;
const RETRY_MS = 200;
/** A match that still isn't ready by then has gone wrong, so nobody else is sent to it. */
const LONGEST_START_MS = 60_000;

interface Settings {
  readonly host: MatchHost;
  readonly store: LobbyStore;
  /** The wait before the first retry. It doubles each time. */
  readonly retryDelayMs?: number;
}

/** What someone looking for a match needs to know about one that hasn't finished. */
interface Running {
  readonly lobby: Lobby;
  /** A match that is starting has nobody in it yet, but will take whoever is sent there. */
  readonly isOpen: boolean;
  readonly players: number;
}

/** Finds matches and lets players into them. Knows nothing about where matches run. */
export class LobbyService {
  readonly #host: MatchHost;
  readonly #store: LobbyStore;
  readonly #retryDelayMs: number;
  readonly #requests: MatchRequests;

  constructor({ host, store, retryDelayMs = RETRY_MS }: Settings) {
    this.#host = host;
    this.#store = store;
    this.#retryDelayMs = retryDelayMs;
    this.#requests = new MatchRequests(retryDelayMs);
  }

  /** The fullest match with room in it, or a new one if there is none. */
  async findMatch(): Promise<PlayReply> {
    for (let attempt = 1; attempt <= FIND_TRIES; attempt++) {
      const running = await this.#running();
      const [best] = running.filter(({ isOpen }) => isOpen).sort((a, b) => b.players - a.players);
      if (best) return { status: "found", code: best.lobby.code };

      const place = freePlace(running, this.#store.places);
      if (!place) return { status: "busy" };
      const lobby = newLobby(place);
      if (await this.#store.add(lobby)) {
        await this.#startMatch(lobby);
        return { status: "found", code: lobby.code };
      }
      // Someone else got that place first. Looking again finds their match, so they end up together.
      await pauseAfter(attempt, this.#retryDelayMs);
    }
    throw new Error("Too many people were looking for a match at once");
  }

  /** Every match that hasn't finished. Matches end on their own, and leave their places behind. */
  async #running(): Promise<readonly Running[]> {
    const running = await Promise.all(
      (await this.#store.list()).map(async (lobby) => {
        const found = await this.#look(lobby);
        if (!found) await this.#store.remove(lobby.code);
        return found;
      }),
    );
    return running.filter((each) => each !== undefined);
  }

  /** Nothing if it is over. */
  async #look(lobby: Lobby): Promise<Running | undefined> {
    const isNew = Date.now() - lobby.askedAt < LONGEST_START_MS;
    const starting = { lobby, isOpen: isNew, players: 0 };
    // Whoever was starting it must have been cut off, if it has been this long.
    if (!lobby.matchId) return isNew ? starting : undefined;
    const state = await this.#host.state(lobby.matchId);
    if (state === "over") return undefined;
    if (state === "starting") return starting;
    const vacancy = await this.#requests.vacancy(await this.#host.reach(lobby.matchId));
    return vacancy ? { lobby, ...vacancy } : starting;
  }

  /** Its place is already taken, so nothing is ever started that the limits don't allow. */
  async #startMatch({ code, ticketSecret }: Lobby): Promise<void> {
    try {
      const matchId = await this.#host.start(
        JSON.stringify({ ticketSecret } satisfies StartMessage),
      );
      try {
        await this.#store.setMatch(code, matchId);
      } catch (error) {
        // Nobody could ever find this match, and it would keep running without counting as a place.
        await this.#host.stop(matchId);
        throw error;
      }
    } catch (error) {
      await this.#store.remove(code);
      throw error;
    }
  }

  /** The ticket says who they are, so the match can tell them from everyone else. */
  async join(code: string, player: Identity): Promise<JoinReply> {
    const lobby = await this.#store.find(code.trim().toUpperCase());
    if (!lobby) return { status: "not-found" };

    if (!lobby.matchId) return { status: "starting" };
    const state = await this.#host.state(lobby.matchId);
    if (state === "over") return { status: "not-found" };
    if (state === "starting") return { status: "starting" };

    const match = await this.#host.reach(lobby.matchId);
    const seat = await this.#requests.reserveSeat(match, () =>
      signTicket(lobby.ticketSecret, player),
    );
    return { status: "ready", address: match.address, protocols: match.protocols, seat };
  }
}

/** The lowest, so that people looking at the same moment go for the same one. */
function freePlace(running: readonly Running[], places: number): number | undefined {
  const taken = new Set(running.map(({ lobby }) => lobby.place));
  return Array.from({ length: places }, (_, index) => index + 1).find((each) => !taken.has(each));
}
