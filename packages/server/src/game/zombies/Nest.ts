import { type Building, type GameMap, isInBuilding, type Point } from "@deadseed/shared";
import type { Zombie } from "./Zombie.ts";

/** The zombies in one building, who sleep until someone disturbs any of them. */
export class Nest {
  readonly building: Building;
  readonly #zombies: Zombie[] = [];

  constructor(building: Building) {
    this.building = building;
  }

  get isAsleep(): boolean {
    return this.#zombies.every(({ isAsleep }) => isAsleep);
  }

  add(zombie: Zombie): void {
    this.#zombies.push(zombie);
  }

  /** Coming in wakes them all, and so does shooting one from outside. */
  listen(map: GameMap, people: readonly Point[]): void {
    const isDisturbed =
      !this.isAsleep || people.some((person) => isInBuilding(map, this.building, person));
    if (isDisturbed) for (const zombie of this.#zombies) zombie.wake();
  }
}
