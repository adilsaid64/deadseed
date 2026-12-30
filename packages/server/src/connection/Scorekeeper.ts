import type { PlayerStore } from "@deadseed/players";
import { TICKS_PER_SECOND } from "@deadseed/shared";
import type { StatsGained } from "@deadseed/shared/lobby";
import type { Tally } from "../game/Tally.ts";

/** All a match may do with players. AWS allows it nothing else: see `infra/matchServer.ts`. */
export type StatsSaver = Pick<PlayerStore, "addStats" | "saveScore">;

/** Saves what everyone does in one match. */
export class Scorekeeper {
  readonly #store: StatsSaver;
  /** Whose stats already include this match. */
  readonly #counted = new Set<string>();
  readonly #saving = new Set<Promise<void>>();

  constructor(store: StatsSaver) {
    this.#store = store;
  }

  /** Adds what someone has done since last time, and keeps their score if it is their best. */
  async save(account: string, { kills, deaths, ticksAlive }: Tally, score: number): Promise<void> {
    const matches = this.#counted.has(account) ? 0 : 1;
    if (matches + kills + deaths + ticksAlive === 0) return;
    this.#counted.add(account);
    const secondsAlive = Math.round(ticksAlive / TICKS_PER_SECOND);
    const saving = this.#write(account, { matches, kills, deaths, secondsAlive }, score);
    this.#saving.add(saving);
    await saving;
    this.#saving.delete(saving);
  }

  /** Waits for anything still being saved. */
  async finish(): Promise<void> {
    await Promise.all(this.#saving);
  }

  /** A failure is only logged, so the match goes on. */
  async #write(account: string, gained: StatsGained, score: number): Promise<void> {
    try {
      await Promise.all([
        this.#store.addStats(account, gained),
        this.#store.saveScore(account, score),
      ]);
    } catch (error) {
      console.error("Couldn't save someone's stats", error);
    }
  }
}
