import type { Viewer } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { palette } from "../palette.ts";

const LASTS_MS = 70;

interface Shot {
  readonly from: Viewer;
  readonly distance: number;
  /** From the middle of whoever fired to the end of their gun. */
  readonly toMuzzle: number;
  age: number;
}

/** The flash and streak of every shot being fired right now. */
export class Gunfire {
  readonly #pen: GameObjects.Graphics;
  #shots: Shot[] = [];

  constructor(scene: Scene, depth: number) {
    this.#pen = scene.add.graphics().setDepth(depth);
  }

  add(from: Viewer, distance: number, toMuzzle: number): void {
    this.#shots.push({ from, distance, toMuzzle, age: 0 });
  }

  draw(elapsedMs: number): void {
    this.#pen.clear();
    this.#shots = this.#shots.filter(({ age }) => age < LASTS_MS);
    for (const shot of this.#shots) {
      this.#drawShot(shot);
      // After drawing, so that even a slow computer shows each one once.
      shot.age += elapsedMs;
    }
  }

  #drawShot({ from, distance, toMuzzle, age }: Shot): void {
    const strength = 1 - age / LASTS_MS;
    const at = (along: number): [number, number] => [
      from.x + Math.cos(from.aim) * along,
      from.y + Math.sin(from.aim) * along,
    ];
    if (distance > toMuzzle) {
      this.#pen.lineStyle(2, palette.gunfire.streak, strength * 0.7);
      this.#pen.lineBetween(...at(toMuzzle), ...at(distance));
      this.#pen.fillStyle(palette.gunfire.streak, strength);
      this.#pen.fillCircle(...at(distance), 3);
    }
    this.#pen.fillStyle(palette.gunfire.flash, strength * 0.5);
    this.#pen.fillCircle(...at(toMuzzle + 4), 9);
    this.#pen.fillStyle(palette.gunfire.streak, strength);
    this.#pen.fillCircle(...at(toMuzzle + 2), 4);
  }
}
