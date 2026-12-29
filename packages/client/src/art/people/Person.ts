import type { Stance } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import type { Figure } from "./Figure.ts";
import type { Look } from "./look.ts";
import { forgetParts } from "./parts.ts";
import { Swimmer } from "./Swimmer.ts";
import { Walker } from "./Walker.ts";

interface Pose {
  readonly x: number;
  readonly y: number;
  readonly aim: number;
  readonly stance: Stance;
}

/** The most one frame adds to a stride or stroke, so appearing somewhere new isn't a giant step. */
const LONGEST_STEP = 12;

/** Someone seen from above. */
export class Person {
  readonly #container: GameObjects.Container;
  readonly #figures: Readonly<Record<Stance, Figure>>;

  constructor(scene: Scene, id: string, look: Look, depth: number) {
    this.#figures = {
      walking: new Walker(scene, id, look),
      swimming: new Swimmer(scene, id, look),
    };
    const parts = Object.values(this.#figures).flatMap(({ below, turning }) => [below, turning]);
    this.#container = scene.add.container(0, 0, parts).setDepth(depth);
    // This also happens when the match closes.
    this.#container.once("destroy", () => forgetParts(scene, id));
  }

  place({ x, y, aim, stance }: Pose, elapsedMs: number): void {
    const moved = Math.hypot(x - this.#container.x, y - this.#container.y);
    this.#container.setPosition(x, y);
    for (const { below, turning } of Object.values(this.#figures)) {
      below.setVisible(false);
      turning.setVisible(false);
    }
    const figure = this.#figures[stance];
    figure.below.setVisible(true);
    figure.turning.setVisible(true).setRotation(aim);
    figure.move(Math.min(moved, LONGEST_STEP), elapsedMs);
  }

  set opacity(value: number) {
    this.#container.setAlpha(value);
  }

  get opacity(): number {
    return this.#container.alpha;
  }

  destroy(): void {
    this.#container.destroy();
  }
}
