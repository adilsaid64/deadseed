import type { GameObjects, Scene } from "phaser";
import { palette } from "../palette.ts";
import { drawBody } from "./body.ts";
import { fillOval, newCanvas } from "./canvas.ts";
import type { Look } from "./look.ts";

/** Drawn at double size, so people stay sharp when the camera is close. */
const DETAIL = 2;
const WIDTH = 72;
const MIDDLE = WIDTH / 2;

/** Someone seen from above. */
export class Person {
  readonly #container: GameObjects.Container;
  readonly #turning: GameObjects.Container;
  readonly #boots: readonly [GameObjects.Image, GameObjects.Image];
  readonly #body: GameObjects.Image;
  #stride = 0;

  constructor(scene: Scene, id: string, look: Look, depth: number) {
    const image = (key: string, x = 0, y = 0): GameObjects.Image =>
      scene.add.image(x, y, key).setScale(1 / DETAIL);
    drawPart(scene, "person-shadow", (pen) => fillOval(pen, palette.shadow, 0, 0, 14));
    drawPart(scene, "person-boot", (pen) => fillOval(pen, palette.person.boots, 0, 0, 6, 4));
    const bodyKey = `person-${id}`;
    drawPart(scene, bodyKey, (pen) => drawBody(pen, look));

    this.#boots = [image("person-boot", 0, -6), image("person-boot", 0, 6)];
    this.#body = image(bodyKey);
    this.#turning = scene.add.container(0, 0, [...this.#boots, this.#body]);
    this.#container = scene.add
      .container(0, 0, [image("person-shadow", 4, 5), this.#turning])
      .setDepth(depth);
  }

  place(x: number, y: number, aim: number): void {
    const moved = Math.hypot(x - this.#container.x, y - this.#container.y);
    this.#stride = moved < 0.05 ? 0 : this.#stride + Math.min(moved, 12) * 0.06;
    const swing = Math.sin(this.#stride);
    this.#boots[0].x = swing * 5;
    this.#boots[1].x = -swing * 5;
    this.#body.rotation = swing * 0.07;
    this.#turning.rotation = aim;
    this.#container.setPosition(x, y);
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

/** Draws a part the first time it is needed, then reuses it. */
function drawPart(scene: Scene, key: string, draw: (pen: CanvasRenderingContext2D) => void): void {
  if (scene.textures.exists(key)) return;
  const texture = newCanvas(scene, key, WIDTH * DETAIL, WIDTH * DETAIL);
  texture.context.setTransform(DETAIL, 0, 0, DETAIL, MIDDLE * DETAIL, MIDDLE * DETAIL);
  draw(texture.context);
  texture.refresh();
}
