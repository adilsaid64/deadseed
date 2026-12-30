import { Condition, type GameMap, type Holdable, isGun, traceShots } from "@deadseed/shared";
import type { PlayerState, ZombieState } from "@deadseed/shared/messages";
import type { Scene } from "phaser";
import { Blood, type BloodOwner } from "../art/Blood.ts";
import type { Character } from "../art/characters/Character.ts";
import { Gunfire } from "../art/Gunfire.ts";
import { muzzleAt } from "../art/items/itemArt.ts";
import { Depth } from "../scene/Depth.ts";
import type { Seen } from "./Crowd.ts";

type Fighter = Seen<PlayerState | ZombieState>;

/** Draws shots and injuries. It only looks like it: the server decides what was really hit. */
export class Fight {
  readonly #map: GameMap;
  readonly #gunfire: Gunfire;
  readonly #blood: Blood;

  constructor(scene: Scene, map: GameMap) {
    this.#map = map;
    this.#gunfire = new Gunfire(scene, Depth.Gunfire);
    this.#blood = new Blood(scene, map, { stains: Depth.Stains, drops: Depth.Drops });
  }

  get bloodDrops(): number {
    return this.#blood.dropsInAir;
  }

  /** Anyone in view can be in the way, whoever they are. */
  showShot(shooter: Fighter, held: Holdable, inView: readonly Fighter[]): void {
    // They may have swapped the gun for something else already.
    if (!isGun(held)) return;
    const targets = inView.filter(
      ({ id, being }) => id !== shooter.id && being.condition === Condition.Up,
    );
    const { x, y } = shooter;
    for (const { aim, distance } of traceShots(this.#map, shooter, held, targets)) {
      this.#gunfire.add({ x, y, aim }, distance, muzzleAt[held]);
    }
  }

  showHurt(owner: BloodOwner, { x, y, aim, being }: Fighter, character: Character): void {
    character.flash();
    this.#blood.spill({ x, y, aim, owner, isFatal: being.condition === Condition.Dead });
  }

  draw(elapsedMs: number): void {
    this.#gunfire.draw(elapsedMs);
    this.#blood.draw(elapsedMs);
  }
}
