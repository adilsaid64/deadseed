import { byRank, NOBODY, TICKS_PER_SECOND, tuning } from "@deadseed/shared";
import { type MatchState, SquadState } from "@deadseed/shared/messages";
import { conquest } from "./tuning.ts";

type Scoreboard = Pick<MatchState, "secondsLeft" | "squads" | "winner">;

interface Holdings {
  /** How many bases there are altogether. */
  readonly count: number;
  /** Those that a squad has. */
  of(squad: number): ReadonlySet<number>;
}

/** The clock and the points, and so who wins. */
export class Contest {
  readonly #state: Scoreboard;
  readonly #bases: Holdings;
  #ticks = 0;
  #hasHadRivals = false;

  constructor(state: Scoreboard, bases: Holdings, secondsLong: number) {
    this.#state = state;
    this.#bases = bases;
    state.secondsLeft = secondsLong;
    state.winner = NOBODY;
    for (let squad = 0; squad < tuning.match.squads; squad++) {
      state.squads.push(new SquadState().assign({ points: 0 }));
    }
  }

  /**
   * Takes how many squads are playing. Returns whether the match is over. A squad with nobody to
   * beat plays on for the best score it can get, even with every base.
   */
  step(squadsPlaying: number): boolean {
    if (squadsPlaying > 1) this.#hasHadRivals = true;
    const conqueror = this.#held.findIndex((bases) => bases >= this.#bases.count);
    if (this.#hasHadRivals && conqueror >= 0) {
      this.#state.winner = conqueror;
      return true;
    }
    this.#ticks++;
    if (this.#ticks % TICKS_PER_SECOND !== 0) return false;
    for (const [squad, bases] of this.#held.entries()) {
      this.#give(squad, conquest.pointsPerSecond(bases));
    }
    this.#state.secondsLeft--;
    if (this.#state.secondsLeft > 0) return false;
    this.#state.winner = this.#leader();
    return true;
  }

  /** For a squad that has killed one of another squad. */
  countKill(squad: number): void {
    this.#give(squad, conquest.pointsPerKill);
  }

  /** How many bases each squad has. */
  get #held(): number[] {
    return this.#state.squads.map((_, squad) => this.#bases.of(squad).size);
  }

  #give(squad: number, points: number): void {
    const state = this.#state.squads[squad];
    if (state) state.points += points;
  }

  /** Nobody, if it is a draw. */
  #leader(): number {
    const held = this.#held;
    const [first, second] = this.#state.squads
      .map(({ points }, squad) => ({ squad, points, bases: held[squad] ?? 0 }))
      .sort(byRank);
    if (!first) return NOBODY;
    return second && byRank(first, second) === 0 ? NOBODY : first.squad;
  }
}
