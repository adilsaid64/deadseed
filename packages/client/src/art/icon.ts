import { createRandom, pickFrom, smoothNoise } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { brighten, css, mix, type Rgb } from "./colour.ts";

/** What makes one seed different from the next. */
interface Look {
  /** From 0 to 1, in patches about this many squares wide. */
  readonly noise: (x: number, y: number, patch: number, detail: number) => number;
  readonly halfWidth: number;
  readonly eyeRadius: number;
  /** How far up the blood can reach and how far down the moss can, as a share of the shell. */
  readonly blood: number;
  readonly moss: number;
  readonly leaf: Rgb;
  readonly leansLeft: boolean;
}

/** The picture is this many squares across. */
const SQUARES = 32;
/** Big enough for a phone's home screen. */
const SQUARE = 6;
const MIDDLE = (SQUARES - 1) / 2;
const SHELL = { top: 8, bottom: 30 };
/** Only sizes that come out as neat shapes in whole squares. */
const EYE = { fromMiddle: 4.5, y: 18, radii: [2.3, 2.9, 3.3] };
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

/** Added to the seed, to give each detail its own pattern. */
const Detail = { Ground: 0, Edge: 1, Wear: 2, Blood: 3, Moss: 4 } as const;

/** A dead seed: a skull with something growing out of it. No two are quite alike. */
export function paintIcon(canvas: HTMLCanvasElement, seed: number): void {
  canvas.width = SQUARES * SQUARE;
  canvas.height = SQUARES * SQUARE;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const look = chooseLook(seed);
  const paint = (x: number, y: number, colour: Rgb): void => {
    pen.fillStyle = css(colour);
    pen.fillRect(x * SQUARE, y * SQUARE, SQUARE, SQUARE);
  };
  for (let y = 0; y < SQUARES; y++) {
    for (let x = 0; x < SQUARES; x++) paint(x, y, shellAt(look, x, y) ?? groundAt(look, x, y));
  }
  SPROUT.rows.forEach((row, down) => {
    const colour = brighten(look.leaf, 1.13 - down * 0.06);
    [...row].forEach((mark, across) => {
      const x = SPROUT.left + across;
      if (mark === "#") paint(look.leansLeft ? SQUARES - 1 - x : x, SPROUT.top + down, colour);
    });
  });
}

function chooseLook(seed: number): Look {
  const random = createRandom(seed);
  const between = (least: number, most: number): number => least + random() * (most - least);
  return {
    noise: (x, y, patch, detail) => smoothNoise(x / patch, y / patch, seed + detail),
    halfWidth: between(10.5, 12.5),
    eyeRadius: pickFrom(EYE.radii, random()),
    blood: between(0.2, 0.5),
    moss: between(0.1, 0.38),
    // Anywhere from fresh green to nearly withered.
    leaf: mix(palette.title.leaf, palette.icon.withered, between(0, 0.8)),
    leansLeft: random() < 0.5,
  };
}

/** Night-time grass, lit from the middle. */
function groundAt({ noise }: Look, x: number, y: number): Rgb {
  const { ground, glow } = palette.icon;
  const distance = Math.hypot(x - MIDDLE, y - MIDDLE) / SQUARES;
  const light = Math.max(0, 0.75 - distance) * (0.5 + noise(x, y, 4, Detail.Ground));
  return mix(ground, glow, Math.min(1, light));
}

/** Nothing outside the shell. */
function shellAt(look: Look, x: number, y: number): Rgb | undefined {
  const { noise } = look;
  const down = (y - SHELL.top) / (SHELL.bottom - SHELL.top);
  if (down < 0 || down > 1) return undefined;
  // Round at the top and pointed at the bottom, like a seed.
  const halfWidth = look.halfWidth * Math.sin(Math.PI * (0.12 + down * 0.88) ** 0.75) ** 0.7;
  const across = Math.abs(x - MIDDLE);
  const inside = halfWidth + (noise(x, y, 3, Detail.Edge) - 0.5) * 1.6 - across;
  if (inside < 0) return undefined;

  const { bone, blood } = palette.title;
  if (Math.hypot(across - EYE.fromMiddle, y - EYE.y) < look.eyeRadius) return palette.icon.ground;
  if (inside < 1) return brighten(bone, 0.4);
  const light = 1.08 - down * 0.2 - (noise(x, y, 3, Detail.Wear) > 0.62 ? 0.16 : 0);
  if (down > 0.95 - noise(x, y, 2.5, Detail.Blood) * look.blood) return brighten(blood, light);
  if (down < noise(x, y, 3, Detail.Moss) * look.moss) return brighten(look.leaf, light * 0.85);
  return brighten(bone, light);
}
