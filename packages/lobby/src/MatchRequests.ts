import { VACANCY_PATH, type Vacancy } from "@deadseed/server/vacancy";
import type { Seat } from "@deadseed/shared/lobby";
import type { MatchAddress } from "./MatchHost.ts";
import { pauseAfter } from "./pauseAfter.ts";

const SEAT_TRIES = 5;
/** Fewer, as someone is waiting for the answer from every match. */
const VACANCY_TRIES = 2;
const LONGEST_ANSWER_MS = 5000;

/**
 * What the lobby asks of a running match. MicroVMs sometimes turn requests away when busy or just
 * started, so each is tried a few times.
 */
export class MatchRequests {
  readonly #retryDelayMs: number;

  constructor(retryDelayMs: number) {
    this.#retryDelayMs = retryDelayMs;
  }

  /** Nothing if it can't say, such as when it is still starting. */
  async vacancy(match: MatchAddress): Promise<Vacancy | undefined> {
    const response = await this.#send(match, VACANCY_PATH, VACANCY_TRIES);
    return response?.ok ? ((await response.json()) as Vacancy) : undefined;
  }

  /** Each ticket only works once, so every try needs a new one. */
  async reserveSeat(match: MatchAddress, newTicket: () => string): Promise<Seat> {
    const response = await this.#send(match, "/matchmake/join/match", SEAT_TRIES, () => ({
      method: "POST",
      body: JSON.stringify({ ticket: newTicket() }),
    }));
    if (!response) throw new Error("The match didn't answer");
    if (response.ok) return (await response.json()) as Seat;
    const reply = (await response.json().catch(() => ({}))) as { code?: number };
    throw new Error(`The match refused a seat (${response.status}, ${reply.code})`);
  }

  async #send(
    { address, headers }: MatchAddress,
    path: string,
    tries: number,
    newRequest: () => RequestInit = () => ({}),
  ): Promise<Response | undefined> {
    for (let attempt = 1; attempt <= tries; attempt++) {
      if (attempt > 1) await pauseAfter(attempt - 1, this.#retryDelayMs);
      const response = await fetch(`${address}${path}`, {
        ...newRequest(),
        headers: { ...headers, "content-type": "application/json" },
        signal: AbortSignal.timeout(LONGEST_ANSWER_MS),
      }).catch(() => undefined);
      if (response && !isWorthRetrying(response.status)) return response;
    }
    return undefined;
  }
}

function isWorthRetrying(status: number): boolean {
  return status === 429 || (status >= 502 && status <= 504);
}
