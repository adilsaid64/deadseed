import type { GameMap, Point } from "@deadseed/shared";
import { ChaseMap } from "./ChaseMap.ts";
import type { Zombie } from "./Zombie.ts";

/** An attack on one base. Its zombies head there, unless someone close by distracts them. */
export class Raid {
  /** Its place in the map's list of buildings. */
  readonly building: number;
  readonly toBase: ChaseMap;
  readonly #raiders = new Set<Zombie>();

  /** Takes a place inside the base, for them to gather at. */
  constructor(map: GameMap, building: number, inside: Point) {
    this.building = building;
    this.toBase = new ChaseMap(map);
    this.toBase.update([inside]);
  }

  get isOver(): boolean {
    return [...this.#raiders].every(({ isAlive }) => !isAlive);
  }

  add(zombie: Zombie): void {
    this.#raiders.add(zombie);
  }

  /** Which way a zombie should go. Those that aren't in the raid only look for people. */
  waysFor(zombie: Zombie, toPeople: ChaseMap): ChaseMap {
    if (!this.#raiders.has(zombie)) return toPeople;
    const steps = toPeople.stepsFrom(zombie.state);
    return steps >= 0 && steps <= zombie.distractedWithin ? toPeople : this.toBase;
  }
}
