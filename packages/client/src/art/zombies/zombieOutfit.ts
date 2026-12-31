import {
  createRandom,
  hashText,
  pickFrom,
  type Random,
  tuning,
  ZombieKind,
} from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillBlob, fillOval } from "../canvas.ts";
import type { Outfit } from "../characters/Outfit.ts";
import { brighten, css, type Rgb } from "../colour.ts";

interface Colours {
  readonly eyes: string;
  readonly skin: readonly Rgb[];
  readonly clothes: readonly Rgb[];
}

const COLOURS: Readonly<Record<ZombieKind, Colours>> = {
  [ZombieKind.Walker]: palette.zombie.walker,
  [ZombieKind.Runner]: palette.zombie.runner,
  [ZombieKind.Brute]: palette.zombie.brute,
};
/** Zombies of one kind share this many looks, so that a crowd doesn't need a picture for each one. */
const LOOKS = 16;
const ARM_WIDTH = 5.5;

interface ZombieLook {
  readonly eyes: string;
  readonly skin: Rgb;
  readonly clothes: Rgb;
  readonly hair: Rgb | undefined;
  /** Decides where the tears, wounds and stains are. */
  readonly seed: number;
  /** One arm usually hangs lower than the other. */
  readonly droop: number;
}

/** The same zombie looks the same on every screen. */
export function zombieOutfit(id: string, kind: ZombieKind, artSeed: number): Outfit {
  const number = hashText(`${artSeed}/zombie/${id}`) % LOOKS;
  const look = zombieLook(
    COLOURS[kind],
    createRandom(hashText(`${artSeed}/zombie-look/${number}`)),
  );
  return {
    key: `zombie/${kind}/${number}`,
    isShared: true,
    // As big as what you have to hit.
    size: tuning.zombies[kind].hitRadius / tuning.zombies[ZombieKind.Walker].hitRadius,
    drawBody: (pen) => drawBody(pen, look),
    drawTorso: (pen) => drawTorso(pen, look),
    drawArm: (pen) => drawArm(pen, look, [0, 0], [14, 0]),
    drawHead: (pen) => drawHead(pen, look),
  };
}

function zombieLook(colours: Colours, random: Random): ZombieLook {
  return {
    eyes: colours.eyes,
    skin: pickFrom(colours.skin, random()),
    clothes: pickFrom(colours.clothes, random()),
    hair: random() < 0.55 ? pickFrom(palette.person.hair, random()) : undefined,
    seed: Math.floor(random() * 2 ** 32),
    droop: random() * 5,
  };
}

/** Reaching forwards with both arms, which nobody alive does. */
function drawBody(pen: CanvasRenderingContext2D, look: ZombieLook): void {
  drawArm(pen, look, [2, -11], [17, -8]);
  drawArm(pen, look, [2, 11], [17 - look.droop, 7 + look.droop / 2]);
  drawTorso(pen, look);
  drawHead(pen, look);
}

type Place = readonly [x: number, y: number];

/** Bare from the elbow, where the sleeve has torn off. */
function drawArm(
  pen: CanvasRenderingContext2D,
  { skin, clothes }: ZombieLook,
  shoulder: Place,
  hand: Place,
): void {
  const elbow: Place = [(shoulder[0] + hand[0]) / 2, (shoulder[1] + hand[1]) / 2];
  pen.lineCap = "round";
  pen.lineWidth = ARM_WIDTH;
  for (const [colour, end] of [
    [brighten(skin, 0.92), hand],
    [brighten(clothes, 0.85), elbow],
  ] as const) {
    pen.strokeStyle = css(colour);
    pen.beginPath();
    pen.moveTo(...shoulder);
    pen.lineTo(...end);
    pen.stroke();
  }
  fillOval(pen, css(skin), hand[0] + 1, hand[1], 3.2);
}

function drawTorso(pen: CanvasRenderingContext2D, { skin, clothes, seed }: ZombieLook): void {
  const random = createRandom(seed);
  fillOval(pen, css(brighten(clothes, 0.6)), -1, 0, 9.8, 14.6);
  fillOval(pen, css(clothes), -1, 0, 9, 13.8);
  pen.save();
  pen.beginPath();
  pen.ellipse(-1, 0, 9, 13.8, 0, 0, Math.PI * 2);
  pen.clip();
  const spot = (colour: string, size: number): void =>
    fillBlob(pen, random, colour, random() * 14 - 8, random() * 24 - 12, size);
  for (let stain = 0; stain < 3; stain++) spot(css(brighten(clothes, 0.72)), 2 + random() * 3);
  for (let tear = 0; tear < 2; tear++) spot(css(skin), 1.8 + random() * 1.8);
  spot(css(palette.zombie.wound), 1.6 + random() * 1.8);
  pen.restore();
}

function drawHead(pen: CanvasRenderingContext2D, { eyes, skin, hair, seed }: ZombieLook): void {
  const random = createRandom(seed + 1);
  fillOval(pen, css(brighten(skin, 0.7)), 2.5, 0, 7.6);
  fillOval(pen, css(skin), 3, 0, 6.8);
  if (hair) {
    // Only patches of it are left.
    for (let patch = 0; patch < 3; patch++) {
      fillBlob(pen, random, css(brighten(hair, 0.8)), random() * 4 - 2, random() * 9 - 4.5, 2.8);
    }
  }
  fillBlob(pen, random, css(palette.zombie.wound), random() * 3, random() * 7 - 3.5, 1.5);
  for (const side of [-2.8, 2.8]) fillOval(pen, eyes, 7.4, side, 1.7);
}
