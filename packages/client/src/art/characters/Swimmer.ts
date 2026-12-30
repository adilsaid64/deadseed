import type { GameObjects, Scene } from "phaser";
import { palette } from "../../palette.ts";
import { newPicture } from "../pictures.ts";
import type { Figure } from "./Figure.ts";
import type { Outfit } from "./Outfit.ts";

const RIPPLES = 2;
const RIPPLE_LASTS_MS = 1500;
const STROKES_PER_PIXEL = 0.075;
/** Treading water still moves the arms a little. */
const STROKES_PER_MS = 0.0022;

/** Where each bit of wave starts and how long it is, in radians, then its radius and thickness. */
const WAVES = [
  [0.3, 0.7, 29, 2],
  [1.9, 0.45, 26, 1.4],
  [2.9, 0.85, 30, 1.8],
  [4.5, 0.35, 27, 1.4],
  [5.3, 0.55, 30, 1.6],
] as const;

/** Someone in the water: a head and two arms, with the rest of them showing faintly below. */
export class Swimmer implements Figure {
  readonly below: GameObjects.Container;
  readonly turning: GameObjects.Container;
  readonly #rings: readonly GameObjects.Image[];
  readonly #arms: readonly [GameObjects.Image, GameObjects.Image];
  #stroke = 0;
  #age = 0;

  constructor(scene: Scene, outfit: Outfit) {
    this.#rings = Array.from({ length: RIPPLES }, () =>
      newPicture(scene, "everyone/ripple", drawRipple),
    );
    this.below = scene.add.container(0, 0, [...this.#rings]);

    const arm = (): GameObjects.Image => newPicture(scene, `${outfit.key}/arm`, outfit.drawArm);
    this.#arms = [arm().setPosition(1, -8), arm().setPosition(1, 8)];
    const underwater = newPicture(scene, `${outfit.key}/torso`, outfit.drawTorso).setAlpha(0.5);
    const head = newPicture(scene, `${outfit.key}/head`, outfit.drawHead);
    this.turning = scene.add.container(0, 0, [underwater, ...this.#arms, head]);
  }

  move(distance: number, elapsedMs: number): void {
    this.#stroke += distance * STROKES_PER_PIXEL + elapsedMs * STROKES_PER_MS;
    const spread = 0.15 + (1 - Math.cos(this.#stroke)) * 0.6;
    this.#arms[0].rotation = -spread;
    this.#arms[1].rotation = spread;

    this.#age += elapsedMs / RIPPLE_LASTS_MS;
    this.#rings.forEach((ring, index) => {
      const age = (this.#age + index / RIPPLES) % 1;
      ring.setScale(0.25 + age * 0.4).setAlpha((1 - age) * 0.4);
      ring.setRotation(index * 2.1);
    });
  }
}

/** Broken bits of wave. A whole circle would look like a marker round the player. */
function drawRipple(pen: CanvasRenderingContext2D): void {
  pen.strokeStyle = palette.ripple;
  pen.lineCap = "round";
  for (const [start, length, radius, thickness] of WAVES) {
    pen.lineWidth = thickness;
    pen.beginPath();
    pen.arc(0, 0, radius, start, start + length);
    pen.stroke();
  }
}
