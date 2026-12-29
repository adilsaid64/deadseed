import type { GameObjects, Scene } from "phaser";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { drawBody } from "./body.ts";
import type { Figure } from "./Figure.ts";
import type { Look } from "./look.ts";
import { newOwnPart, newSharedPart } from "./parts.ts";

const STRIDES_PER_PIXEL = 0.06;

/** Someone on foot, with a swing in their step. */
export class Walker implements Figure {
  readonly below: GameObjects.Image;
  readonly turning: GameObjects.Container;
  readonly #boots: readonly [GameObjects.Image, GameObjects.Image];
  readonly #body: GameObjects.Image;
  #stride = 0;

  constructor(scene: Scene, id: string, look: Look) {
    this.below = newSharedPart(scene, "shadow", (pen) =>
      fillOval(pen, palette.shadow, 0, 0, 14),
    ).setPosition(4, 5);
    const boot = (): GameObjects.Image =>
      newSharedPart(scene, "boot", (pen) => fillOval(pen, palette.person.boots, 0, 0, 6, 4));
    this.#boots = [boot().setY(-6), boot().setY(6)];
    this.#body = newOwnPart(scene, id, "body", (pen) => drawBody(pen, look));
    this.turning = scene.add.container(0, 0, [...this.#boots, this.#body]);
  }

  move(distance: number): void {
    this.#stride = distance < 0.05 ? 0 : this.#stride + distance * STRIDES_PER_PIXEL;
    const swing = Math.sin(this.#stride);
    this.#boots[0].x = swing * 5;
    this.#boots[1].x = -swing * 5;
    this.#body.rotation = swing * 0.07;
  }
}
