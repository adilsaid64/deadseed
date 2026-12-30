import { createRandom, type Random } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { brighten, css, mix, type Rgb } from "./colour.ts";

/** Each # is a solid block. The name only needs these four letters. */
const LETTERS = {
  D: ["#####.", "######", "##..##", "##..##", "##..##", "##..##", "##..##", "######", "#####."],
  E: ["######", "######", "##....", "#####.", "#####.", "##....", "##....", "######", "######"],
  A: ["..##..", ".####.", "##..##", "##..##", "######", "######", "##..##", "##..##", "##..##"],
  S: [".#####", "######", "##....", "#####.", ".#####", "....##", "....##", "######", "#####."],
} as const;
const [DEAD, SEED] = [
  ["D", "E", "A", "D"],
  ["S", "E", "E", "D"],
] as const;
const LETTER = { width: 6, height: 9, gap: 1 };
/** Room for what grows out of the top, and what drips from the bottom. In blocks. */
const ABOVE = 4;
const BELOW = 3;
const BLOCK = 16;
/** How much of a letter's end is blood or moss. Any more and it is hard to read. */
const MOST_COVERED = 0.6;

/** The game's name, in the same chunky squares as its ground. Half is bleeding, half is growing. */
export function paintTitle(canvas: HTMLCanvasElement, seed: number): void {
  const { blood, leaf } = palette.title;
  const letters = [...DEAD, ...SEED];
  canvas.width = (letters.length * (LETTER.width + LETTER.gap) - LETTER.gap) * BLOCK;
  canvas.height = (ABOVE + LETTER.height + BELOW) * BLOCK;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const random = createRandom(seed);
  letters.forEach((letter, index) => {
    const left = index * (LETTER.width + LETTER.gap);
    const isDead = index < DEAD.length;
    LETTERS[letter].forEach((row, y) => {
      [...row].forEach((mark, x) => {
        if (mark !== "#") return;
        const fromTop = y / (LETTER.height - 1);
        // Soaked from the bottom, or overgrown from the top.
        const colour = isDead
          ? coveredBone(blood, fromTop, random)
          : coveredBone(leaf, 1 - fromTop, random);
        paintBlock(pen, colour, left + x, ABOVE + y);
        if (isDead && y === LETTER.height - 1) drip(pen, random, left + x);
        if (!isDead && y === 0) sprout(pen, random, left + x);
      });
    });
  });
}

/** A block of bone, more likely to be covered in blood or moss the nearer it is to that end. */
function coveredBone(cover: Rgb, nearness: number, random: Random): Rgb {
  const isCovered = random() < MOST_COVERED * nearness ** 3;
  return brighten(isCovered ? cover : palette.title.bone, 0.86 + random() * 0.14);
}

function drip(pen: CanvasRenderingContext2D, random: Random, x: number): void {
  if (random() < 0.6) return;
  const length = 1 + Math.floor(random() * BELOW);
  for (let down = 0; down < length; down++) {
    const colour = brighten(palette.title.blood, 0.9 - down * 0.12);
    paintBlock(pen, colour, x, ABOVE + LETTER.height + down);
  }
}

/** A stem with a leaf on one side. */
function sprout(pen: CanvasRenderingContext2D, random: Random, x: number): void {
  if (random() < 0.65) return;
  const { leaf, bone } = palette.title;
  const height = 1 + Math.floor(random() * (ABOVE - 1));
  const bend = random() < 0.5 ? -0.5 : 0.5;
  for (let up = 1; up <= height; up++) {
    paintBlock(pen, brighten(leaf, 0.75 + up * 0.08), x + 0.25, ABOVE - up, 0.5);
  }
  paintBlock(pen, mix(leaf, bone, 0.2), x + 0.25 + bend, ABOVE - height - 0.5, 0.75);
}

function paintBlock(
  pen: CanvasRenderingContext2D,
  colour: Rgb,
  x: number,
  y: number,
  width = 1,
): void {
  pen.fillStyle = css(colour);
  pen.fillRect(x * BLOCK, y * BLOCK, width * BLOCK, BLOCK);
}
