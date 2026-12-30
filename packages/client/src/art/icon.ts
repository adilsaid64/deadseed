import { smoothNoise } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { brighten, css, mix, type Rgb } from "./colour.ts";

/** The picture is this many squares across. */
const SQUARES = 32;
/** Big enough for a phone's home screen. */
const SQUARE = 6;
const MIDDLE = (SQUARES - 1) / 2;
const SHELL = { top: 8, bottom: 30, halfWidth: 11.5 };
const EYE = { fromMiddle: 4.5, y: 18, radius: 3.3 };
/** Each # is a square of leaf or stem. */
const SPROUT = {
  left: 10,
  top: 2,
  rows: [
    "........#####",
    "##.....#####.",
    "####...####..",
    ".#######.....",
    ".....##......",
    ".....##......",
    ".....##......",
  ],
};

/** Always the same number, so players come to know the icon. Each detail adds its own to it. */
const SEED = 7;
const Detail = { Ground: 0, Edge: 1, Wear: 2, Blood: 3, Moss: 4 } as const;

/** A dead seed: a skull with something growing out of it. */
export function paintIcon(canvas: HTMLCanvasElement): void {
  canvas.width = SQUARES * SQUARE;
  canvas.height = SQUARES * SQUARE;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const paint = (x: number, y: number, colour: Rgb): void => {
    pen.fillStyle = css(colour);
    pen.fillRect(x * SQUARE, y * SQUARE, SQUARE, SQUARE);
  };
  for (let y = 0; y < SQUARES; y++) {
    for (let x = 0; x < SQUARES; x++) paint(x, y, shellAt(x, y) ?? groundAt(x, y));
  }
  SPROUT.rows.forEach((row, down) => {
    const colour = brighten(palette.title.leaf, 1.13 - down * 0.06);
    [...row].forEach((mark, across) => {
      if (mark === "#") paint(SPROUT.left + across, SPROUT.top + down, colour);
    });
  });
}

/** Night-time grass, lit from the middle. */
function groundAt(x: number, y: number): Rgb {
  const { ground, glow } = palette.icon;
  const distance = Math.hypot(x - MIDDLE, y - MIDDLE) / SQUARES;
  const light = Math.max(0, 0.75 - distance) * (0.5 + noise(x, y, 4, Detail.Ground));
  return mix(ground, glow, Math.min(1, light));
}

/** Nothing outside the shell. */
function shellAt(x: number, y: number): Rgb | undefined {
  const down = (y - SHELL.top) / (SHELL.bottom - SHELL.top);
  if (down < 0 || down > 1) return undefined;
  // Round at the top and pointed at the bottom, like a seed.
  const halfWidth = SHELL.halfWidth * Math.sin(Math.PI * (0.12 + down * 0.88) ** 0.75) ** 0.7;
  const across = Math.abs(x - MIDDLE);
  const inside = halfWidth + (noise(x, y, 3, Detail.Edge) - 0.5) * 1.6 - across;
  if (inside < 0) return undefined;

  const { bone, blood, leaf } = palette.title;
  if (Math.hypot(across - EYE.fromMiddle, y - EYE.y) < EYE.radius) return palette.icon.ground;
  if (inside < 1) return brighten(bone, 0.4);
  const light = 1.08 - down * 0.2 - (noise(x, y, 3, Detail.Wear) > 0.62 ? 0.16 : 0);
  if (down > 0.95 - noise(x, y, 2.5, Detail.Blood) * 0.34) return brighten(blood, light);
  if (down < noise(x, y, 3, Detail.Moss) * 0.24) return brighten(leaf, light * 0.85);
  return brighten(bone, light);
}

/** From 0 to 1, in patches about this many squares wide. */
function noise(x: number, y: number, patch: number, detail: number): number {
  return smoothNoise(x / patch, y / patch, SEED + detail);
}
