import { createRandom, type Random } from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillBlob, fillOval } from "../canvas.ts";
import { brighten, css, mix, type Rgb } from "../colour.ts";

export const PATTERNS = [
  "plain",
  "bands",
  "stripes",
  "panels",
  "quilted",
  "camo",
  "checked",
  "shoulders",
] as const;
export type Pattern = (typeof PATTERNS)[number];

/** Half the coat's length from chest to back, and half its width across the shoulders. */
const DEPTH = 9;
const WIDTH = 14;

/**
 * Draws the body of a coat, facing right. The pattern's sizes and places come from the seed. It
 * only uses shades of the coat's own colour, so that "the green one" is always the same person.
 */
export function drawCoat(
  pen: CanvasRenderingContext2D,
  coat: Rgb,
  pattern: Pattern,
  seed: number,
): void {
  fillOval(pen, css(brighten(coat, 0.6)), -1, 0, DEPTH + 0.8, WIDTH + 0.8);
  fillOval(pen, css(coat), -1, 0, DEPTH, WIDTH);
  pen.save();
  pen.beginPath();
  pen.ellipse(-1, 0, DEPTH, WIDTH, 0, 0, Math.PI * 2);
  pen.clip();
  const random = createRandom(seed);
  const dark = css(brighten(coat, 0.62));
  const light = css(mix(coat, palette.person.coatLight, 0.45));
  drawPattern(pen, pattern, random, random() < 0.5 ? [dark, light] : [light, dark]);
  pen.restore();
}

function drawPattern(
  pen: CanvasRenderingContext2D,
  pattern: Pattern,
  random: Random,
  [first, second]: readonly [string, string],
): void {
  const across = (colour: string, y: number, height: number): void => {
    pen.fillStyle = colour;
    pen.fillRect(-DEPTH - 2, y, DEPTH * 2 + 2, height);
  };
  switch (pattern) {
    case "plain":
      return;
    case "bands": {
      // The same on both arms, like a sports jacket.
      let edge = WIDTH - 1 - random() * 2;
      const bands = 1 + Math.floor(random() * 3);
      for (let band = 0; band < bands; band++) {
        const height = 1.4 + random() * 1.8;
        const colour = band % 2 === 0 ? first : second;
        across(colour, edge - height, height);
        across(colour, -edge, height);
        edge -= height + 0.8 + random() * 1.5;
      }
      return;
    }
    case "stripes": {
      const gap = 3 + random() * 3;
      const height = gap * (0.3 + random() * 0.3);
      for (let y = -WIDTH + random() * gap; y < WIDTH; y += gap) across(first, y, height);
      return;
    }
    case "panels":
      // A different colour each side of a slightly uneven middle.
      across(first, random() * 5 - 2.5, WIDTH * 2);
      if (random() < 0.5) across(second, -WIDTH, 4 + random() * 3);
      return;
    case "quilted": {
      const gap = 3.2 + random() * 2.2;
      pen.strokeStyle = first;
      pen.lineWidth = 0.9;
      pen.beginPath();
      for (let start = -WIDTH * 2; start < WIDTH * 2; start += gap) {
        pen.moveTo(-WIDTH, start - WIDTH);
        pen.lineTo(WIDTH, start + WIDTH);
        pen.moveTo(-WIDTH, start + WIDTH);
        pen.lineTo(WIDTH, start - WIDTH);
      }
      pen.stroke();
      return;
    }
    case "camo": {
      const spots = 10 + Math.floor(random() * 8);
      for (let spot = 0; spot < spots; spot++) {
        const x = (random() * 2 - 1) * DEPTH;
        const y = (random() * 2 - 1) * WIDTH;
        fillBlob(pen, random, spot % 3 === 0 ? second : first, x, y, 1.6 + random() * 2.4);
      }
      return;
    }
    case "checked": {
      const gap = 4 + random() * 2.5;
      pen.globalAlpha = 0.6;
      for (let y = -WIDTH + random() * gap; y < WIDTH; y += gap) across(first, y, gap * 0.4);
      pen.fillStyle = second;
      for (let x = -DEPTH - 1 + random() * gap; x < DEPTH; x += gap) {
        pen.fillRect(x, -WIDTH, gap * 0.4, WIDTH * 2);
      }
      return;
    }
    case "shoulders": {
      const height = 4 + random() * 4;
      across(first, WIDTH - height, height);
      across(first, -WIDTH, height);
    }
  }
}
