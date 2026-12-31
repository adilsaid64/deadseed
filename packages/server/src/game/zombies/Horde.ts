import { randomBytes } from "node:crypto";
import { type GameMap, isInBuilding, type Point, type Random, ZombieKind } from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";
import type { Doors } from "../Doors.ts";
import type { Survivor } from "../Survivor.ts";
import { horde, nests } from "../tuning.ts";
import { Arrivals } from "./Arrivals.ts";
import { ChaseMap } from "./ChaseMap.ts";
import { Nest } from "./Nest.ts";
import { Raid } from "./Raid.ts";
import { spreadOut } from "./spreadOut.ts";
import { type Beginning, distanceBetween, Zombie } from "./Zombie.ts";

interface Settings {
  readonly map: GameMap;
  readonly doors: Doors;
  /** Where to put what browsers may be sent. */
  readonly states: MatchState["zombies"];
  /** Must be secret, or someone could work out where zombies will come from. */
  readonly random: Random;
  /** Not counting those asleep in nests. */
  readonly mostAlive: number;
  /** Whether zombies sleep in the bases that nobody holds. */
  readonly hasNests: boolean;
}

/** Every zombie in the match. */
export class Horde {
  readonly #settings: Settings;
  readonly #toPeople: ChaseMap;
  readonly #arrivals: Arrivals;
  readonly #zombies = new Map<string, Zombie>();
  /** By their buildings' places in the map's list. */
  readonly #nests = new Map<number, Nest>();
  #nestSize: number = nests.startWith;
  #raid: Raid | undefined;
  #tick = 0;
  #ticksUntilArrival: number = horde.ticksBetweenArrivals;

  constructor(settings: Settings) {
    this.#settings = settings;
    this.#toPeople = new ChaseMap(settings.map);
    this.#arrivals = new Arrivals(settings.map, settings.random);
  }

  /** Moves every zombie forward by one tick. */
  step(people: readonly Survivor[]): void {
    const { doors, map } = this.#settings;
    const alive = people.filter(({ isAlive }) => isAlive);
    const places = alive.map(({ state }) => state);
    if (this.#tick++ % horde.ticksBetweenPaths === 0) {
      this.#toPeople.update(places);
    }
    for (const zombie of this.#zombies.values()) zombie.countTick();
    for (const nest of this.#nests.values()) nest.listen(map, places);
    this.#clearBodies();
    if (this.#raid?.isOver) this.#raid = undefined;
    this.#welcomeMore(people);
    const walking = this.living;
    for (const zombie of walking) {
      const ways = this.#raid?.waysFor(zombie, this.#toPeople) ?? this.#toPeople;
      zombie.chase(nearest(zombie, alive), { map, doors, ways });
    }
    spreadOut(walking, map);
  }

  get living(): Zombie[] {
    return [...this.#zombies.values()].filter(({ isAlive }) => isAlive);
  }

  get isRaiding(): boolean {
    return this.#raid !== undefined;
  }

  /**
   * Sends zombies to a base, all from the same direction. They gather at a place inside it. If they
   * are already on their way there, these join them.
   */
  raid(
    building: number,
    inside: Point,
    kinds: readonly ZombieKind[],
    people: readonly Survivor[],
  ): void {
    if (this.#raid?.building !== building) {
      this.#raid = new Raid(this.#settings.map, building, inside);
    }
    const { toBase } = this.#raid;
    const places = this.#arrivals.findPack(kinds.length, toBase, this.#toPeople, people);
    for (const [index, kind] of kinds.entries()) {
      const place = places[index];
      if (!place) return;
      this.#raid.add(this.#add({ ...place, kind }));
    }
  }

  /**
   * For when nobody has a base any more. Zombies already in there go to sleep, and others join them,
   * though never where someone would see them appear. With someone inside they stay away, or they
   * would wake up all round them.
   */
  infest(index: number, people: readonly Survivor[]): void {
    const { hasNests, map } = this.#settings;
    if (this.#raid?.building === index) this.#raid = undefined;
    const building = map.buildings[index];
    if (!building) throw new Error("The map has no such building");
    if (!hasNests || people.some(({ state }) => isInBuilding(map, building, state))) return;
    const nest = new Nest(building);
    this.#nests.set(index, nest);
    const inside = this.living.filter(({ state }) => isInBuilding(map, building, state));
    for (const zombie of inside) {
      zombie.sleep();
      nest.add(zombie);
    }
    this.#fill(nest, this.#nestSize - inside.length, people);
  }

  /**
   * For when a squad has a new base. Anything still in there goes, as squads that join late are
   * given a base without having to clear it. The other nests get more crowded.
   */
  leaveNest(index: number, people: readonly Survivor[]): void {
    const left = this.#nests.get(index);
    if (!left) return;
    this.#nests.delete(index);
    const { map } = this.#settings;
    for (const [id, zombie] of this.#zombies) {
      if (zombie.isAlive && isInBuilding(map, left.building, zombie.state)) this.#remove(id);
    }
    const growBy = Math.min(nests.growBy, nests.most - this.#nestSize);
    this.#nestSize += growBy;
    for (const nest of this.#nests.values()) {
      if (nest.isAsleep) this.#fill(nest, growBy, people);
    }
  }

  #fill(nest: Nest, count: number, people: readonly Survivor[]): void {
    const taken = this.living.map(({ state }) => state);
    const places = this.#arrivals.findInside(nest.building, count, taken, people);
    for (const [index, place] of places.entries()) {
      const kind = index % nests.runnerEvery === 0 ? ZombieKind.Runner : ZombieKind.Walker;
      const aim = (this.#settings.random() * 2 - 1) * Math.PI;
      nest.add(this.#add({ ...place, kind, aim, isAsleep: true }));
    }
  }

  /** This and `#remove` are the only places that change who is in the horde. */
  #add(beginning: Omit<Beginning, "speed">): Zombie {
    const speed = 1 + (this.#settings.random() * 2 - 1) * horde.speedVaries;
    const zombie = new Zombie({ ...beginning, speed });
    // Not made from the secret seed, because browsers see these and could work back to it.
    const id = randomBytes(6).toString("base64url");
    this.#zombies.set(id, zombie);
    this.#settings.states.set(id, zombie.state);
    return zombie;
  }

  #remove(id: string): void {
    this.#zombies.delete(id);
    this.#settings.states.delete(id);
  }

  #clearBodies(): void {
    for (const [id, zombie] of this.#zombies) {
      if (zombie.isGone) this.#remove(id);
    }
  }

  #welcomeMore(people: readonly Survivor[]): void {
    if (this.#ticksUntilArrival > 0) this.#ticksUntilArrival--;
    const wanted = Math.min(this.#settings.mostAlive, people.length * horde.perPlayer);
    const awake = this.living.filter(({ isAsleep }) => !isAsleep).length;
    if (this.#ticksUntilArrival > 0 || awake >= wanted) return;
    const place = this.#arrivals.findOne(this.#toPeople, people);
    if (!place) return;
    this.#add({ ...place, kind: ZombieKind.Walker });
    this.#ticksUntilArrival = horde.ticksBetweenArrivals;
  }
}

function nearest(zombie: Zombie, people: readonly Survivor[]): Survivor | undefined {
  let best: Survivor | undefined;
  let closest = Infinity;
  for (const person of people) {
    const distance = distanceBetween(zombie.state, person.state);
    if (distance >= closest) continue;
    closest = distance;
    best = person;
  }
  return best;
}
