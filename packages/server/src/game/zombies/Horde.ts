import { randomBytes } from "node:crypto";
import {
  canSee,
  type GameMap,
  isInBuilding,
  isLandmark,
  middleOfTile,
  type Point,
  type Random,
  slide,
  Tile,
  tileAt,
  ZombieKind,
} from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";
import type { Doors } from "../Doors.ts";
import type { Survivor } from "../Survivor.ts";
import { fairness, horde, nests } from "../tuning.ts";
import { tilesIn } from "../world/grid.ts";
import { ChaseMap } from "./ChaseMap.ts";
import { Nest } from "./Nest.ts";
import { distanceBetween, Zombie } from "./Zombie.ts";

/** Places to try each tick when one is due to arrive. */
const TRIES = 20;

interface Settings {
  readonly map: GameMap;
  readonly doors: Doors;
  /** Where to put what browsers may be sent. */
  readonly states: MatchState["zombies"];
  /** Must be secret, or someone could work out where zombies will come from. */
  readonly random: Random;
  /** Not counting those asleep in nests. */
  readonly mostAlive: number;
}

/** Every zombie in the match. */
export class Horde {
  readonly #settings: Settings;
  readonly #ways: ChaseMap;
  readonly #zombies = new Map<string, Zombie>();
  /** By their buildings' places in the map's list. */
  readonly #nests = new Map<number, Nest>();
  #nestSize: number = nests.startWith;
  #tick = 0;
  #ticksUntilArrival: number = horde.ticksBetweenArrivals;

  constructor(settings: Settings) {
    this.#settings = settings;
    this.#ways = new ChaseMap(settings.map);
  }

  /** Moves every zombie forward by one tick. */
  step(people: readonly Survivor[]): void {
    const { doors, map } = this.#settings;
    const alive = people.filter(({ isAlive }) => isAlive);
    const places = alive.map(({ state }) => state);
    if (this.#tick++ % horde.ticksBetweenPaths === 0) {
      this.#ways.update(places);
    }
    for (const zombie of this.#zombies.values()) zombie.countTick();
    for (const nest of this.#nests.values()) nest.listen(map, places);
    this.#clearBodies();
    this.#welcomeMore(people);
    const surroundings = { map, doors, ways: this.#ways };
    const walking = this.living;
    for (const zombie of walking) {
      zombie.chase(nearest(zombie, alive), surroundings);
    }
    this.#spreadOut(walking);
  }

  get living(): Zombie[] {
    return [...this.#zombies.values()].filter(({ isAlive }) => isAlive);
  }

  /**
   * Fills a building with zombies, asleep, though never where someone would see them appear. With
   * someone inside they stay away, or they would wake up all round them.
   */
  infest(index: number, people: readonly Survivor[]): void {
    const building = this.#settings.map.buildings[index];
    if (!building) throw new Error("The map has no such building");
    if (people.some(({ state }) => isInBuilding(this.#settings.map, building, state))) return;
    const nest = new Nest(building);
    this.#nests.set(index, nest);
    this.#fill(nest, this.#nestSize, people);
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
    this.#nestSize += nests.growBy;
    for (const nest of this.#nests.values()) {
      if (nest.isAsleep) this.#fill(nest, nests.growBy, people);
    }
  }

  #fill(nest: Nest, count: number, people: readonly Survivor[]): void {
    const { map, random } = this.#settings;
    const taken = this.living.map(({ state }) => state);
    const free = [...tilesIn(nest.building)]
      .filter(([x, y]) => tileAt(map, x, y) === Tile.Floor)
      .map(([x, y]) => middleOfTile(x, y))
      .filter((place) =>
        taken.every((other) => distanceBetween(other, place) > horde.personalSpace),
      )
      .filter((place) => !this.#isSeen(place, people));
    for (let added = 0; added < count; added++) {
      const [place] = free.splice(Math.floor(random() * free.length), 1);
      if (!place) return;
      const kind = added % nests.runnerEvery === 0 ? ZombieKind.Runner : ZombieKind.Walker;
      const aim = (random() * 2 - 1) * Math.PI;
      const zombie = new Zombie({ ...place, kind, aim, speed: this.#anySpeed(), isAsleep: true });
      nest.add(zombie);
      this.#add(zombie);
    }
  }

  /** This and `#remove` are the only places that change who is in the horde. */
  #add(zombie: Zombie): void {
    // Not made from the secret seed, because browsers see these and could work back to it.
    const id = randomBytes(6).toString("base64url");
    this.#zombies.set(id, zombie);
    this.#settings.states.set(id, zombie.state);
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
    if (
      this.#ticksUntilArrival > 0 ||
      this.living.filter(({ isAsleep }) => !isAsleep).length >= wanted
    )
      return;
    for (let tries = 0; tries < TRIES; tries++) {
      if (!this.#tryArriving(people)) continue;
      this.#ticksUntilArrival = horde.ticksBetweenArrivals;
      return;
    }
  }

  /** Never where someone would see it appear, or inside a base. */
  #tryArriving(people: readonly Survivor[]): boolean {
    const { map, random } = this.#settings;
    const index = Math.floor(random() * map.tiles.length);
    const steps = this.#ways.stepsAt(index);
    const { nearest, furthest } = horde.arriveBetween;
    if (steps < nearest || steps > furthest) return false;
    const place = middleOfTile(index % map.size, Math.floor(index / map.size));
    if (map.buildings.some((each) => isLandmark(each.kind) && isInBuilding(map, each, place)))
      return false;
    if (this.#isSeen(place, people)) return false;
    this.#add(new Zombie({ ...place, kind: ZombieKind.Walker, speed: this.#anySpeed() }));
    return true;
  }

  #isSeen(place: Point, people: readonly Survivor[]): boolean {
    const { map } = this.#settings;
    return people.some(({ state }) => canSee(state, place, map, fairness.earlySend));
  }

  #anySpeed(): number {
    return 1 + (this.#settings.random() * 2 - 1) * horde.speedVaries;
  }

  /** Pushes apart any that overlap, so a crowd looks like a crowd. */
  #spreadOut(zombies: readonly Zombie[]): void {
    const { map } = this.#settings;
    zombies.forEach(({ state: one }, index) => {
      for (const { state: other } of zombies.slice(index + 1)) {
        const distance = distanceBetween(one, other);
        if (distance >= horde.personalSpace) continue;
        // Two in exactly the same place still need a direction to go.
        const across = distance === 0 ? 1 : (other.x - one.x) / distance;
        const down = distance === 0 ? 0 : (other.y - one.y) / distance;
        const push = (horde.personalSpace - distance) / 4;
        slide(one, -across * push, -down * push, map);
        slide(other, across * push, down * push, map);
      }
    });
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
