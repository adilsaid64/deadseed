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

interface Standing {
  readonly squad: number;
  readonly points: number;
  readonly bases: number;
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
      state.squads.push(new SquadState().assign({ points: 0, wavesBeaten: 0 }));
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
    this.#state.winner = this.#winner();
    return true;
  }

  /** For a squad that has killed one of another squad. */
  countKill(squad: number): void {
    this.#give(squad, conquest.pointsPerKill);
  }

  /** For a squad that has kept its base through a wave. */
  countWave(squad: number): void {
    this.#give(squad, conquest.pointsPerWave);
    const state = this.#state.squads[squad];
    if (state) state.wavesBeaten++;
  }

  /** How many bases each squad has. */
  get #held(): number[] {
    return this.#state.squads.map((_, squad) => this.#bases.of(squad).size);
  }

  #give(squad: number, points: number): void {
    const state = this.#state.squads[squad];
    if (state) state.points += points;
  }

  /** The squads in front, out of those with a base. More than one if they are level. */
  get leadersWithBases(): number[] {
    return leadersOf(this.#standings.filter(({ bases }) => bases > 0));
  }

  get #standings(): Standing[] {
    const held = this.#held;
    return this.#state.squads.map(({ points }, squad) => ({
      squad,
      points,
      bases: held[squad] ?? 0,
    }));
  }

  /** Nobody, if it is a draw. */
  #winner(): number {
    const [leader = NOBODY, another] = leadersOf(this.#standings);
    return another === undefined ? leader : NOBODY;
  }
}

function leadersOf(standings: readonly Standing[]): number[] {
  const [first] = [...standings].sort(byRank);
  return standings
    .filter((standing) => first && byRank(first, standing) === 0)
    .map(({ squad }) => squad);
}
