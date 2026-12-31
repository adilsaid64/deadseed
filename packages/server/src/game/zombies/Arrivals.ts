import {
  type Building,
  canSee,
  type GameMap,
  isInBuilding,
  isLandmark,
  middleOfTile,
  type Point,
  type Random,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import type { Survivor } from "../Survivor.ts";
import { fairness, horde, waves } from "../tuning.ts";
import { tilesIn } from "../world/grid.ts";
import type { ChaseMap } from "./ChaseMap.ts";
import { distanceBetween } from "./Zombie.ts";

const { tileSize } = tuning.world;
/** Places to try when looking for one. */
const TRIES = 20;

/** Finds places for zombies to appear, which is never where someone would see it happen. */
export class Arrivals {
  readonly #map: GameMap;
  readonly #random: Random;

  /** What is random must be secret, or someone could work out where zombies will come from. */
  constructor(map: GameMap, random: Random) {
    this.#map = map;
    this.#random = random;
  }

  /** Somewhere outside bases that isn't too far from people. Nothing, if it finds none quickly. */
  findOne(toPeople: ChaseMap, people: readonly Survivor[]): Point | undefined {
    const { nearest, furthest } = horde.arriveBetween;
    for (let tries = 0; tries < TRIES; tries++) {
      const index = Math.floor(this.#random() * this.#map.tiles.length);
      const steps = toPeople.stepsAt(index);
      if (steps < nearest || steps > furthest) continue;
      const place = this.#middleOf(index);
      if (!this.#isInBase(place) && !this.#isSeen(place, people)) return place;
    }
    return undefined;
  }

  /** Dry places close to each other, for zombies that set out for a base together. */
  findPack(
    count: number,
    toBase: ChaseMap,
    toPeople: ChaseMap,
    people: readonly Survivor[],
  ): Point[] {
    const places = this.#placesAround(toBase, toPeople);
    // Checking who can see a place is slow, so only until there are enough.
    const [first] = this.#firstUnseen(this.#shuffled(places), 1, people);
    if (!first) return [];
    places.sort((a, b) => distanceBetween(first, a) - distanceBetween(first, b));
    return this.#firstUnseen(places, count, people);
  }

  /** Bare floor in a building with nobody on it. */
  findInside(
    building: Building,
    count: number,
    taken: readonly Point[],
    people: readonly Survivor[],
  ): Point[] {
    const free = [...tilesIn(building)]
      .filter(([x, y]) => tileAt(this.#map, x, y) === Tile.Floor)
      .map(([x, y]) => middleOfTile(x, y))
      .filter((place) => taken.every((other) => distanceBetween(other, place) > tileSize / 2));
    return this.#firstUnseen(this.#shuffled(free), count, people);
  }

  #placesAround(toBase: ChaseMap, toPeople: ChaseMap): Point[] {
    const { nearest, furthest } = waves.arriveBetween;
    const places: Point[] = [];
    this.#map.tiles.forEach((tile, index) => {
      const steps = toBase.stepsAt(index);
      if (tile === Tile.Water || steps < nearest || steps > furthest) return;
      const stepsToPeople = toPeople.stepsAt(index);
      if (stepsToPeople >= 0 && stepsToPeople < horde.arriveBetween.nearest) return;
      const place = this.#middleOf(index);
      if (!this.#isInBase(place)) places.push(place);
    });
    return places;
  }

  #firstUnseen(places: readonly Point[], count: number, people: readonly Survivor[]): Point[] {
    const unseen: Point[] = [];
    for (const place of places) {
      if (unseen.length >= count) break;
      if (!this.#isSeen(place, people)) unseen.push(place);
    }
    return unseen;
  }

  #shuffled(places: readonly Point[]): Point[] {
    return places
      .map((place) => ({ place, order: this.#random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ place }) => place);
  }

  #middleOf(index: number): Point {
    const { size } = this.#map;
    return middleOfTile(index % size, Math.floor(index / size));
  }

  #isInBase(place: Point): boolean {
    return this.#map.buildings.some(
      (each) => isLandmark(each.kind) && isInBuilding(this.#map, each, place),
    );
  }

  #isSeen(place: Point, people: readonly Survivor[]): boolean {
    return people.some(({ state }) => canSee(state, place, this.#map, fairness.earlySend));
  }
}
