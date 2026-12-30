import { createRandom, pickFrom, smoothNoise } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { brighten, css, mix, type Rgb } from "./colour.ts";

/** What makes one seed different from the next. */
interface Look {
  /** From 0 to 1, in patches about this many squares wide. */
  readonly noise: (x: number, y: number, patch: number, detail: number) => number;
  readonly isZombie: boolean;
  /** Its skin, or bare bone. */
  readonly skin: Rgb;
  readonly craniumHalfWidth: number;
  readonly eyeRadius: number;
  /** How far up the blood can reach and how far down the moss can, as a share of the head. */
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
const HEAD = { top: 7, bottom: 29 };
const CRANIUM = { y: 16, halfHeight: 9.3 };
const JAW = { top: 21, halfWidth: 6.7 };
const NOSE = { top: 21, bottom: 23 };
/** How far from the middle the gaps between the teeth are. */
const TEETH = { top: 26, gaps: [1.5, 4.5] };
/** Only sizes that come out as neat shapes in whole squares. */
const EYE = { fromMiddle: 4.5, y: 17, radii: [2.3, 2.9, 3.3] };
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

/** A dead seed: a skull or a zombie's head, with something growing out of it. All are different. */
export function paintIcon(canvas: HTMLCanvasElement, seed: number): void {
  canvas.width = SQUARES * SQUARE;
  canvas.height = SQUARES * SQUARE;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const look = chooseLook(seed);
  const paint = (x: number, y: number, colour: string): void => {
    pen.fillStyle = colour;
    pen.fillRect(x * SQUARE, y * SQUARE, SQUARE, SQUARE);
  };
  for (let y = 0; y < SQUARES; y++) {
    for (let x = 0; x < SQUARES; x++) {
      paint(x, y, css(headAt(look, x, y) ?? groundAt(look, x, y)));
      if (look.isZombie && isPupil(x, y)) paint(x, y, palette.zombie.walker.eyes);
    }
  }
  SPROUT.rows.forEach((row, down) => {
    const colour = css(brighten(look.leaf, 1.13 - down * 0.06));
    [...row].forEach((mark, across) => {
      const x = SPROUT.left + across;
      if (mark === "#") paint(look.leansLeft ? SQUARES - 1 - x : x, SPROUT.top + down, colour);
    });
  });
}

function chooseLook(seed: number): Look {
  const random = createRandom(seed);
  const between = (least: number, most: number): number => least + random() * (most - least);
  const isZombie = random() < 0.5;
  return {
    isZombie,
    skin: isZombie ? pickFrom(palette.zombie.walker.skin, random()) : palette.title.bone,
    noise: (x, y, patch, detail) => smoothNoise(x / patch, y / patch, seed + detail),
    craniumHalfWidth: between(10.8, 12.3),
    eyeRadius: pickFrom(EYE.radii, random()),
    blood: between(0.2, 0.7),
    moss: between(0.4, 1),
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

/** Nothing outside the head. */
function headAt(look: Look, x: number, y: number): Rgb | undefined {
  if (y < HEAD.top || y > HEAD.bottom) return undefined;
  const { noise, skin } = look;
  const across = Math.abs(x - MIDDLE);
  const ragged = (noise(x, y, 3, Detail.Edge) - 0.5) * 1.2;
  const inside = halfWidthAt(look, y) + ragged - across;
  if (inside < 0) return undefined;
  if (isHole(look, across, y)) return palette.icon.ground;

  if (inside < 1) return brighten(skin, 0.4);
  const down = (y - HEAD.top) / (HEAD.bottom - HEAD.top);
  const light = 1.08 - down * 0.2 - (noise(x, y, 3, Detail.Wear) > 0.62 ? 0.16 : 0);
  // Patches, as a whole cap of green over a red chin looks like a strawberry.
  if (1 - down < (noise(x, y, 3, Detail.Blood) - 0.4) * look.blood)
    return brighten(palette.title.blood, light);
  if (down < (noise(x, y, 5, Detail.Moss) - 0.4) * look.moss) {
    return brighten(look.leaf, light * 0.85);
  }
  return brighten(skin, light);
}

/** A round cranium, with a narrower jaw below. */
function halfWidthAt(look: Look, y: number): number {
  const fromMiddle = (y - CRANIUM.y) / CRANIUM.halfHeight;
  const cranium = look.craniumHalfWidth * Math.sqrt(Math.max(0, 1 - fromMiddle ** 2));
  return y < JAW.top ? cranium : Math.max(cranium, JAW.halfWidth);
}

function isPupil(x: number, y: number): boolean {
  return Math.hypot(Math.abs(x - MIDDLE) - EYE.fromMiddle, y - EYE.y) <= 1;
}

function isHole(look: Look, across: number, y: number): boolean {
  const isEye = Math.hypot(across - EYE.fromMiddle, y - EYE.y) < look.eyeRadius;
  const isNose = y >= NOSE.top && y <= NOSE.bottom && across < (y === NOSE.top ? 1 : 2);
  const isGap = y >= TEETH.top && TEETH.gaps.includes(across);
  return isEye || isNose || isGap;
}
