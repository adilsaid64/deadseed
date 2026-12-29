import type { GameObjects, Scene } from "phaser";
import { palette } from "../palette.ts";
import { fillOval, newCanvas } from "./canvas.ts";

/** Drawn at double size, so people stay sharp when the camera is close. */
const DETAIL = 2;
const WIDTH = 72;
const MIDDLE = WIDTH / 2;

export type PersonLook = "self" | "other";

/** Draws every part of a person once. */
export function drawPeople(scene: Scene): void {
  part(scene, "person-shadow", (pen) => fillOval(pen, palette.shadow, 0, 0, 14));
  part(scene, "person-boot", (pen) => fillOval(pen, palette.person.boots, 0, 0, 6, 4));
  part(scene, "person-self", (pen) => {
    drawBody(pen, palette.person.ownCoat, palette.person.ownSleeves, [-2]);
  });
  // Two straps instead of one, so people can be told apart without relying on colour.
  part(scene, "person-other", (pen) => {
    drawBody(pen, palette.person.otherCoat, palette.person.otherSleeves, [-6, 2]);
  });
}

/** Someone seen from above. */
export class Person {
  readonly #container: GameObjects.Container;
  readonly #turning: GameObjects.Container;
  readonly #boots: readonly [GameObjects.Image, GameObjects.Image];
  #stride = 0;

  constructor(scene: Scene, look: PersonLook, depth: number) {
    const image = (key: string, x = 0, y = 0): GameObjects.Image =>
      scene.add.image(x, y, key).setScale(1 / DETAIL);
    this.#boots = [image("person-boot", 0, -6), image("person-boot", 0, 6)];
    this.#turning = scene.add.container(0, 0, [...this.#boots, image(`person-${look}`)]);
    this.#container = scene.add
      .container(0, 0, [image("person-shadow", 4, 5), this.#turning])
      .setDepth(depth);
  }

  place(x: number, y: number, aim: number): void {
    const moved = Math.hypot(x - this.#container.x, y - this.#container.y);
    this.#stride = moved < 0.05 ? 0 : this.#stride + Math.min(moved, 12) * 0.06;
    const swing = Math.sin(this.#stride) * 5;
    this.#boots[0].x = swing;
    this.#boots[1].x = -swing;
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

function part(scene: Scene, key: string, draw: (pen: CanvasRenderingContext2D) => void): void {
  const texture = newCanvas(scene, key, WIDTH * DETAIL, WIDTH * DETAIL);
  texture.context.setTransform(DETAIL, 0, 0, DETAIL, MIDDLE * DETAIL, MIDDLE * DETAIL);
  draw(texture.context);
  texture.refresh();
}

/** Facing right, which is an aim of 0. */
function drawBody(
  pen: CanvasRenderingContext2D,
  coat: string,
  sleeves: string,
  straps: readonly number[],
): void {
  const colours = palette.person;
  pen.fillStyle = colours.gun;
  pen.fillRect(9, 1, 13, 5);
  pen.fillStyle = colours.gunShine;
  pen.fillRect(9, 1, 13, 2);
  fillOval(pen, coat, -1, 0, 8.5, 13.5);
  fillOval(pen, colours.bag, -7, 0, 5, 9);
  pen.fillStyle = colours.strap;
  for (const x of straps) pen.fillRect(x, -12.5, 2.5, 25);
  pen.lineCap = "round";
  pen.lineWidth = 6;
  pen.strokeStyle = sleeves;
  pen.beginPath();
  pen.moveTo(1, -11);
  pen.lineTo(13, 0);
  pen.moveTo(1, 11);
  pen.lineTo(9, 5);
  pen.stroke();
  fillOval(pen, colours.skin, 13, 1, 3);
  fillOval(pen, colours.skin, 2, 0, 8);
  fillOval(pen, colours.hat, 0, 0, 8);
  pen.fillStyle = colours.hatBrim;
  pen.fillRect(5, -5, 5, 10);
}
