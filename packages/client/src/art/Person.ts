import { createRandom } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { palette } from "../palette.ts";
import { fillOval, newCanvas } from "./canvas.ts";
import { drawCoat } from "./coat.ts";
import { brighten, css, mix, type Rgb } from "./colour.ts";
import type { Look } from "./look.ts";

/** Drawn at double size, so people stay sharp when the camera is close. */
const DETAIL = 2;
const WIDTH = 72;
const MIDDLE = WIDTH / 2;
const HEAD_SIZE = 0.72;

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

/** Facing right, which is an aim of 0. */
export function drawBody(pen: CanvasRenderingContext2D, look: Look): void {
  const colours = palette.person;
  const { coat } = look;
  pen.fillStyle = colours.gun;
  pen.fillRect(9, 1, 13, 5);
  pen.fillStyle = colours.gunShine;
  pen.fillRect(9, 1, 13, 2);

  drawBag(pen, look, "under");
  drawCoat(pen, coat, look.pattern, look.patternSeed);
  if (look.isPatched) {
    pen.fillStyle = css(brighten(look.bagColour, 1.1));
    pen.fillRect(-6, 7, 5, 4);
  }
  drawBag(pen, look, "over");
  drawStraps(pen, look.straps);

  pen.lineCap = "round";
  pen.lineWidth = 6;
  pen.strokeStyle = css(brighten(coat, 0.88));
  pen.beginPath();
  pen.moveTo(1, -11);
  pen.lineTo(13, 0);
  pen.moveTo(1, 11);
  pen.lineTo(9, 5);
  pen.stroke();
  if (look.pattern !== "plain") drawCuffs(pen, coat, look.patternSeed);
  const hands = look.hasGloves ? brighten(look.bagColour, 0.7) : look.skin;
  fillOval(pen, css(hands), 13, 1, 3);
  fillOval(pen, css(hands), 9, 5, 2.6);
  if (look.scarf) {
    fillOval(pen, css(look.scarf), 0, 0, 7.4);
    pen.fillStyle = css(brighten(look.scarf, 0.8));
    pen.fillRect(-11, 2.5, 6, 3);
  }
  // Small enough to leave the coat showing, since that is how people are recognised.
  pen.save();
  pen.scale(HEAD_SIZE, HEAD_SIZE);
  drawHead(pen, look, coat);
  pen.restore();
}

/** A band round each sleeve, so the coat's pattern carries on down the arms. */
function drawCuffs(pen: CanvasRenderingContext2D, coat: Rgb, seed: number): void {
  const random = createRandom(seed + 1);
  const along = 0.35 + random() * 0.3;
  pen.lineCap = "butt";
  pen.lineWidth = 6;
  pen.strokeStyle = css(
    random() < 0.5 ? brighten(coat, 0.6) : mix(coat, palette.person.coatLight, 0.5),
  );
  const length = 0.12 + random() * 0.16;
  for (const [fromX, fromY, toX, toY] of [
    [1, -11, 13, 0],
    [1, 11, 9, 5],
  ] as const) {
    const at = (share: number): [number, number] => [
      fromX + (toX - fromX) * share,
      fromY + (toY - fromY) * share,
    ];
    pen.beginPath();
    pen.moveTo(...at(along));
    pen.lineTo(...at(along + length));
    pen.stroke();
  }
}

function drawStraps(pen: CanvasRenderingContext2D, straps: Look["straps"]): void {
  if (straps === "none") return;
  pen.strokeStyle = palette.person.strap;
  pen.lineCap = "butt";
  pen.lineWidth = 2;
  pen.beginPath();
  if (straps === "crossed") {
    pen.moveTo(-7, -9);
    pen.lineTo(5, 9);
    pen.moveTo(-7, 9);
    pen.lineTo(5, -9);
  } else {
    for (const x of straps === "one" ? [-1] : [-5, 3]) {
      pen.moveTo(x, -12.5);
      pen.lineTo(x, 12.5);
    }
  }
  pen.stroke();
}

function drawBag(pen: CanvasRenderingContext2D, look: Look, layer: "under" | "over"): void {
  const base = css(look.bagColour);
  const dark = css(brighten(look.bagColour, 0.72));
  if (layer === "under") {
    if (look.bag === "bedroll") {
      fillOval(pen, dark, -9.5, 0, 4.5, 12.5);
      fillOval(pen, base, -10, 0, 3, 12);
    }
    return;
  }
  if (look.bag === "backpack") {
    fillOval(pen, dark, -9.5, 0, 4, 7);
    fillOval(pen, base, -10, -0.5, 2.8, 5.2);
  } else if (look.bag === "satchel") {
    pen.fillStyle = dark;
    pen.fillRect(-9, 7, 10, 8);
    pen.fillStyle = base;
    pen.fillRect(-9, 7, 10, 4);
  }
}

function drawHead(pen: CanvasRenderingContext2D, look: Look, coat: Rgb): void {
  const hat = css(look.hat);
  const hatDark = css(brighten(look.hat, 0.72));
  const hatLight = css(brighten(look.hat, 1.25));
  const hair = css(look.hair);
  const hairLight = css(brighten(look.hair, 1.35));
  const face = (): void => fillOval(pen, css(look.skin), 2, 0, 8);

  switch (look.head) {
    case "cap":
    case "backwards cap":
      face();
      if (look.head === "backwards cap") fillOval(pen, hair, 1, 0, 7.6);
      fillOval(pen, hat, 0, 0, 8);
      fillOval(pen, hatLight, -2, -2, 3.5);
      pen.fillStyle = hatDark;
      pen.fillRect(look.head === "cap" ? 5 : -11, -5, 5, 10);
      return;
    case "beanie":
      face();
      fillOval(pen, hatDark, -0.5, 0, 8.2);
      fillOval(pen, hat, -1.5, 0, 6.8);
      fillOval(pen, hatLight, -2, 0, 2.6);
      return;
    case "hood":
      fillOval(pen, css(brighten(coat, 0.7)), -1.5, 0, 10, 9.5);
      face();
      fillOval(pen, css(brighten(coat, 0.95)), -2, 0, 8.6, 8.8);
      return;
    case "wide hat":
      fillOval(pen, hatDark, 0, 0, 12, 11.5);
      fillOval(pen, hat, -0.5, -0.5, 11, 10.5);
      fillOval(pen, hatDark, -0.5, 0, 6.8);
      fillOval(pen, hatLight, -1, -0.5, 5.2);
      return;
    case "helmet":
      face();
      fillOval(pen, hatDark, 0, 0, 9);
      fillOval(pen, hat, -0.5, -0.5, 8);
      pen.fillStyle = hatLight;
      pen.fillRect(-8, -1.2, 15, 2.4);
      return;
    case "ponytail":
      fillOval(pen, hair, -11, 1, 5.5, 2.8);
      face();
      fillOval(pen, hair, -0.8, 0, 7.8);
      fillOval(pen, hairLight, -2, -2, 3.4);
      return;
    case "long hair":
      fillOval(pen, hair, -4.5, 0, 8, 9.6);
      face();
      fillOval(pen, hair, -1, 0, 8, 8.4);
      pen.fillStyle = hairLight;
      pen.fillRect(-7, -0.6, 12, 1.4);
      return;
    case "short hair":
      face();
      fillOval(pen, hair, -0.8, 0, 7.4);
      fillOval(pen, hairLight, -2, -2, 3);
      return;
    case "bald":
      face();
      fillOval(pen, css(look.skin), 0, 0, 8);
      fillOval(pen, css(brighten(look.skin, 1.14)), -1, -2.5, 3);
  }
}
