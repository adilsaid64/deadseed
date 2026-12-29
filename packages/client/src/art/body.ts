import { createRandom } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { fillOval } from "./canvas.ts";
import { drawCoat } from "./coat.ts";
import { brighten, css, mix, type Rgb } from "./colour.ts";
import { drawHead } from "./head.ts";
import type { Look } from "./look.ts";

/** From shoulder to hand: the arm that reaches forward, then the other. */
const ARMS = [
  [1, -11, 13, 0],
  [1, 11, 9, 5],
] as const;
const ARM_WIDTH = 6;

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
  pen.lineWidth = ARM_WIDTH;
  pen.strokeStyle = css(brighten(coat, 0.88));
  pen.beginPath();
  for (const [fromX, fromY, toX, toY] of ARMS) {
    pen.moveTo(fromX, fromY);
    pen.lineTo(toX, toY);
  }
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
  drawHead(pen, look);
}

/** A band round each sleeve, so the coat's pattern carries on down the arms. */
function drawCuffs(pen: CanvasRenderingContext2D, coat: Rgb, seed: number): void {
  const random = createRandom(seed + 1);
  const along = 0.35 + random() * 0.3;
  pen.lineCap = "butt";
  pen.lineWidth = ARM_WIDTH;
  pen.strokeStyle = css(
    random() < 0.5 ? brighten(coat, 0.6) : mix(coat, palette.person.coatLight, 0.5),
  );
  const length = 0.12 + random() * 0.16;
  for (const [fromX, fromY, toX, toY] of ARMS) {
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
