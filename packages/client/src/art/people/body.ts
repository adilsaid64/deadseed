import { createRandom } from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { brighten, css, mix } from "../colour.ts";
import { drawCoat } from "./coat.ts";
import { drawHead } from "./head.ts";
import type { Look } from "./look.ts";

interface Arm {
  readonly shoulder: readonly [x: number, y: number];
  readonly wrist: readonly [x: number, y: number];
  readonly hand: readonly [x: number, y: number, radius: number];
}

/** One arm reaches forward along the gun, and the other steadies it. */
const HOLDING_GUN: readonly Arm[] = [
  { shoulder: [1, -11], wrist: [13, 0], hand: [13, 1, 3] },
  { shoulder: [1, 11], wrist: [9, 5], hand: [9, 5, 2.6] },
];
const OUTSTRETCHED: readonly Arm[] = [{ shoulder: [0, 0], wrist: [11, 0], hand: [14, 0, 3] }];
const ARM_WIDTH = 6;

/** Facing right, which is an aim of 0. */
export function drawBody(pen: CanvasRenderingContext2D, look: Look): void {
  const colours = palette.person;
  pen.fillStyle = colours.gun;
  pen.fillRect(9, 1, 13, 5);
  pen.fillStyle = colours.gunShine;
  pen.fillRect(9, 1, 13, 2);

  drawBag(pen, look, "under");
  drawCoat(pen, look.coat, look.pattern, look.patternSeed);
  if (look.isPatched) {
    pen.fillStyle = css(brighten(look.bagColour, 1.1));
    pen.fillRect(-6, 7, 5, 4);
  }
  drawBag(pen, look, "over");
  drawStraps(pen, look.straps);

  drawArms(pen, look, HOLDING_GUN);
  if (look.scarf) {
    fillOval(pen, css(look.scarf), 0, 0, 7.4);
    pen.fillStyle = css(brighten(look.scarf, 0.8));
    pen.fillRect(-11, 2.5, 6, 3);
  }
  drawHead(pen, look);
}

/** One arm held out straight from the shoulder, for swimming. */
export function drawOutstretchedArm(pen: CanvasRenderingContext2D, look: Look): void {
  drawArms(pen, look, OUTSTRETCHED);
}

function drawArms(pen: CanvasRenderingContext2D, look: Look, arms: readonly Arm[]): void {
  pen.lineCap = "round";
  pen.lineWidth = ARM_WIDTH;
  pen.strokeStyle = css(brighten(look.coat, 0.88));
  pen.beginPath();
  for (const { shoulder, wrist } of arms) {
    pen.moveTo(...shoulder);
    pen.lineTo(...wrist);
  }
  pen.stroke();
  if (look.pattern !== "plain") drawCuffs(pen, look, arms);
  const skinOrGlove = css(look.hasGloves ? brighten(look.bagColour, 0.7) : look.skin);
  for (const { hand } of arms) fillOval(pen, skinOrGlove, ...hand);
}

/** A band round each sleeve, so the coat's pattern carries on down the arms. */
function drawCuffs(pen: CanvasRenderingContext2D, look: Look, arms: readonly Arm[]): void {
  const { coat, patternSeed } = look;
  const random = createRandom(patternSeed + 1);
  const along = 0.35 + random() * 0.3;
  pen.lineCap = "butt";
  pen.lineWidth = ARM_WIDTH;
  pen.strokeStyle = css(
    random() < 0.5 ? brighten(coat, 0.6) : mix(coat, palette.person.coatLight, 0.5),
  );
  const length = 0.12 + random() * 0.16;
  for (const { shoulder, wrist } of arms) {
    const [fromX, fromY] = shoulder;
    const [toX, toY] = wrist;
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
