import type { GameObjects, Scene } from "phaser";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { newPicture } from "../pictures.ts";
import type { Figure } from "./Figure.ts";
import type { Outfit } from "./Outfit.ts";

/** Someone lying dead, with their arms where they fell. */
export class Fallen implements Figure {
  readonly below: GameObjects.Image;
  readonly turning: GameObjects.Container;

  constructor(scene: Scene, outfit: Outfit) {
    this.below = newPicture(scene, "everyone/pool", drawPool);
    const arm = (): GameObjects.Image => newPicture(scene, `${outfit.key}/arm`, outfit.drawArm);
    this.turning = scene.add.container(0, 0, [
      arm().setPosition(1, -9).setRotation(-2.1),
      arm().setPosition(1, 9).setRotation(0.8),
      newPicture(scene, `${outfit.key}/torso`, outfit.drawTorso),
      newPicture(scene, `${outfit.key}/head`, outfit.drawHead).setPosition(7, 2).setRotation(0.6),
    ]);
  }
}

function drawPool(pen: CanvasRenderingContext2D): void {
  for (const [x, y, width, height] of [
    [-2, 1, 19, 14],
    [9, -8, 9, 7],
    [-11, 10, 8, 6],
    [14, 11, 4, 3],
  ] as const) {
    fillOval(pen, palette.pool, x, y, width, height);
  }
}
