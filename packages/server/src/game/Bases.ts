import {
  buildingsOf,
  buildingsOpenTo,
  type GameMap,
  isInBuilding,
  NOBODY,
  type Point,
  type Random,
} from "@deadseed/shared";
import { BaseState, type MatchState } from "@deadseed/shared/messages";
import { conquest } from "./tuning.ts";
import { findShelters, placeIn, type Shelter, type Surroundings } from "./world/shelters.ts";

interface SquadMember {
  readonly squad: number;
  readonly state: Point;
}

interface Base {
  readonly shelter: Shelter;
  readonly state: BaseState;
  /** How long its taker has had it to themselves. */
  ticksTaken: number;
}

interface Settings {
  readonly map: GameMap;
  readonly states: MatchState["bases"];
  /** Must be secret, or someone could work out who starts where before they do. */
  readonly random: Random;
  /** Told which of the map's buildings has changed hands. */
  readonly onNewHolder: (building: number, holder: number) => void;
}

/** Who holds each base, and who is taking it from them. */
export class Bases {
  readonly #map: GameMap;
  readonly #onNewHolder: Settings["onNewHolder"];
  /** Each squad's number is the place in this list of the base it starts with. */
  readonly #bases: readonly Base[];
  readonly #settled = new Set<number>();

  constructor({ map, states, random, onNewHolder }: Settings) {
    this.#map = map;
    this.#onNewHolder = onNewHolder;
    this.#bases = findShelters(map, random).map((shelter) => ({
      shelter,
      state: new BaseState().assign({
        building: shelter.index,
        holder: NOBODY,
        taker: NOBODY,
        taken: 0,
        zombies: 0,
      }),
      ticksTaken: 0,
    }));
    states.push(...this.#bases.map(({ state }) => state));
  }

  /** Gives a squad its first base, unless they have had it or someone else has taken it. */
  settle(squad: number): void {
    const base = this.#bases[squad];
    if (!base) throw new Error(`There is no base for squad ${squad}`);
    if (this.#settled.has(squad)) return;
    this.#settled.add(squad);
    if (base.state.holder === NOBODY) this.#setHolder(base, squad);
  }

  /** For when there is nobody left in a squad. */
  abandon(squad: number): void {
    this.#settled.delete(squad);
    for (const base of this.#bases) {
      if (base.state.holder === squad) this.#setHolder(base, NOBODY);
    }
  }

  /** The buildings that a squad holds, by their places in the map's list. */
  of(squad: number): ReadonlySet<number> {
    return buildingsOf(squad, this.#states);
  }

  /** The buildings whose doors open for a squad. */
  openTo(squad: number): ReadonlySet<number> {
    return buildingsOpenTo(squad, this.#states);
  }

  /** The buildings that nobody holds. */
  get spare(): ReadonlySet<number> {
    return buildingsOf(NOBODY, this.#states);
  }

  /** How many there are altogether. */
  get count(): number {
    return this.#bases.length;
  }

  step(living: readonly SquadMember[], zombies: readonly Point[]): void {
    for (const base of this.#bases) {
      base.state.zombies = zombies.filter((zombie) => this.#isIn(base, zombie)).length;
      const inside = new Set(this.#inside(base, living).map(({ squad }) => squad));
      const isDefended = inside.delete(base.state.holder);
      const [taker = NOBODY, another] = inside;
      if (taker === NOBODY) this.#slipBack(base);
      // Nobody gets anywhere while there is anyone to fight, alive or not.
      else if (!isDefended && another === undefined && base.state.zombies === 0) {
        this.#take(base, taker);
      }
    }
  }

  /**
   * Where someone could come back: the nearest base their squad holds with no enemy in it. Nothing
   * if there is none, or whoever is inside would have to fight the same people for ever.
   */
  placeFor(
    { squad, state }: SquadMember,
    living: readonly SquadMember[],
    surroundings: Surroundings,
  ): Point | undefined {
    const [nearest] = this.#bases
      .filter(
        (base) =>
          base.state.holder === squad &&
          this.#inside(base, living).every((person) => person.squad === squad),
      )
      .map(({ shelter }) => ({ shelter, away: distanceTo(shelter, state) }))
      .sort((a, b) => a.away - b.away);
    return nearest && placeIn(this.#map, nearest.shelter, surroundings);
  }

  get #states(): BaseState[] {
    return this.#bases.map(({ state }) => state);
  }

  #inside<T extends SquadMember>(base: Base, people: readonly T[]): T[] {
    return people.filter(({ state }) => this.#isIn(base, state));
  }

  #isIn({ shelter }: Base, place: Point): boolean {
    return isInBuilding(this.#map, shelter.building, place);
  }

  #take(base: Base, taker: number): void {
    if (base.state.taker !== taker) base.ticksTaken = 0;
    base.state.taker = taker;
    this.#setTicks(base, base.ticksTaken + 1);
    if (base.ticksTaken < conquest.ticksToTake) return;
    this.#setHolder(base, taker);
    this.#setTicks(base, 0);
  }

  #setHolder({ state }: Base, holder: number): void {
    state.holder = holder;
    this.#onNewHolder(state.building, holder);
  }

  /** Whoever was taking it has gone, so what they gained drains away. */
  #slipBack(base: Base): void {
    if (base.ticksTaken > 0) this.#setTicks(base, base.ticksTaken - 1);
  }

  #setTicks(base: Base, ticks: number): void {
    base.ticksTaken = ticks;
    base.state.taken = Math.floor((ticks / conquest.ticksToTake) * 100);
    if (ticks === 0) base.state.taker = NOBODY;
  }
}

function distanceTo({ places }: Shelter, { x, y }: Point): number {
  const [middle = { x, y }] = places;
  return Math.hypot(middle.x - x, middle.y - y);
}
