import {
  createRandom,
  type GameMap,
  pickFrom,
  pointNoise,
  type Random,
  smoothNoise,
  Tile,
  tuning,
} from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { type BiomeColours, palette } from "../../palette.ts";
import { fillBlob, newCanvas } from "../canvas.ts";
import { brighten, coloursOf, css, hex, mix, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";
import { forEachTile } from "./forEachTile.ts";
import { SCENERY } from "./scenery.ts";
import { type DrawThing, STREET_THINGS } from "./streetThings.ts";

const { tileSize } = tuning.world;
const WIDTH = 96;
const MIDDLE = WIDTH / 2;
/** How many different trees of each kind are grown for a map. */
const SHAPES_PER_KIND = 10;

export type TreeKind = "broadleaf" | "pine" | "bare" | "thicket" | keyof typeof STREET_THINGS;

type DrawTree = (pen: CanvasRenderingContext2D, random: Random, colours: BiomeColours) => void;

const inMiddle =
  (draw: DrawThing): DrawTree =>
  (pen, random) => {
    pen.translate(MIDDLE, MIDDLE);
    draw(pen, random);
  };

const DRAW: Readonly<Record<TreeKind, DrawTree>> = {
  broadleaf: drawBroadleaf,
  pine: drawPine,
  bare: drawBare,
  thicket: drawThicket,
  container: inMiddle(STREET_THINGS.container),
  vending: inMiddle(STREET_THINGS.vending),
  kiosk: inMiddle(STREET_THINGS.kiosk),
  cooler: inMiddle(STREET_THINGS.cooler),
};

/** Grows a set of trees for this map, then plants one on every tree tile. A city has other things. */
export function plantTrees(scene: Scene, map: GameMap): GameObjects.Image[] {
  const colours = coloursOf(map);
  const { trees: kinds, hasWoods } = SCENERY[map.biome];
  for (const kind of new Set(kinds)) {
    for (let shape = 0; shape < SHAPES_PER_KIND; shape++) {
      const texture = newCanvas(scene, treeKey(kind, shape), WIDTH, WIDTH);
      drawTree(texture.context, kind, map.artSeed + shape * 101, colours);
      texture.refresh();
    }
  }

  const trees: GameObjects.Image[] = [];
  forEachTile(map, ({ tile, x, y, left, top }) => {
    if (tile !== Tile.Tree) return;
    const random = (seed: number): number => pointNoise(x, y, map.artSeed + seed);
    // Mostly decided by where it is, so each wood has its own character, with a few strays.
    const grove = smoothNoise(x / 6, y / 6, map.artSeed + Seed.Grove);
    const kind = pickFrom(kinds, grove * 0.8 + random(Seed.StrayTree) * 0.2);
    const shape = Math.floor(random(Seed.TreeShape) * SHAPES_PER_KIND);
    // Nature is untidy, but people put things down straight.
    const untidiness = hasWoods ? 1 : 0;
    const light = 190 + Math.floor(random(Seed.TreeLight) * 65);
    trees.push(
      scene.add
        .image(
          left + tileSize / 2 + (random(Seed.TreeAcross) - 0.5) * 10 * untidiness,
          top + tileSize / 2 + (random(Seed.TreeDown) - 0.5) * 10 * untidiness,
          treeKey(kind, shape),
        )
        .setScale(1 + (random(Seed.TreeSize) * 0.32 - 0.1) * untidiness)
        .setTint(hex([light, Math.min(255, light + 10), light])),
    );
  });
  return trees;
}

function drawTree(
  pen: CanvasRenderingContext2D,
  kind: TreeKind,
  seed: number,
  colours: BiomeColours,
): void {
  DRAW[kind](pen, createRandom(seed), colours);
}

function treeKey(kind: TreeKind, shape: number): string {
  return `tree-${kind}-${shape}`;
}

/** A round crown, built from overlapping clumps that catch the light at the top left. */
function drawBroadleaf(
  pen: CanvasRenderingContext2D,
  random: Random,
  { leaves: [dark, middle, light] }: BiomeColours,
): void {
  const radius = 26 + random() * 6;
  fillBlob(pen, random, palette.shadow, MIDDLE + 6, MIDDLE + 8, radius);
  fillBlob(pen, random, css(dark), MIDDLE, MIDDLE, radius);
  const clumps = 4 + Math.floor(random() * 4);
  const turn = random() * Math.PI * 2;
  for (let clump = 0; clump < clumps; clump++) {
    const angle = turn + (clump / clumps) * Math.PI * 2;
    const reach = radius * (0.35 + random() * 0.25);
    const x = MIDDLE + Math.cos(angle) * reach - 2;
    const y = MIDDLE + Math.sin(angle) * reach - 3;
    const size = 9 + random() * 6;
    fillBlob(pen, random, css(mix(dark, middle, 0.5 + random() * 0.5)), x, y, size);
    if (x + y < MIDDLE * 2 - 4) {
      fillBlob(pen, random, css(light), x - 3, y - 3, size * (0.35 + random() * 0.2));
    }
  }
}

/** Rings of spiky branches, seen from above. */
function drawPine(
  pen: CanvasRenderingContext2D,
  random: Random,
  { leaves: [dark, middle, light] }: BiomeColours,
): void {
  const points = 8 + Math.floor(random() * 5);
  const radius = 29 + random() * 6;
  const turn = random() * Math.PI;
  const star = (colour: string, x: number, y: number, size: number, twist: number): void => {
    pen.fillStyle = colour;
    pen.beginPath();
    for (let corner = 0; corner < points * 2; corner++) {
      const angle = turn + twist + (corner / points) * Math.PI;
      const reach = size * (corner % 2 === 0 ? 0.9 + random() * 0.2 : 0.62);
      pen.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    pen.closePath();
    pen.fill();
  };
  // Some are darker, some leaner, and only some have caught much light (or snow) on top.
  const depth = 0.8 + random() * 0.35;
  const shine = random();
  const rings = 3 + Math.floor(random() * 3);
  const leanX = (random() - 0.5) * 7;
  const leanY = (random() - 0.5) * 7;
  star(palette.shadow, MIDDLE + 7, MIDDLE + 9, radius, 0);
  for (let ring = 0; ring < rings; ring++) {
    const height = ring / (rings - 1);
    const lit = height < 0.6 ? mix(dark, middle, height / 0.6) : mix(middle, light, height * shine);
    const size = radius * (1 - height * (0.68 + shine * 0.14));
    const x = MIDDLE + leanX * height;
    star(css(brighten(lit, depth)), x, MIDDLE + leanY * height, size, random() * 0.5);
  }
  if (random() < 0.4) return;
  for (let patch = 0; patch < 4; patch++) {
    const angle = Math.PI * (0.9 + random() * 0.8);
    const reach = radius * (0.3 + random() * 0.4);
    const x = MIDDLE + Math.cos(angle) * reach;
    const y = MIDDLE + Math.sin(angle) * reach;
    fillBlob(pen, random, css(mix(middle, light, shine)), x, y, 2 + random() * 3);
  }
}

/** A dead tree. It stands in thick scrub, because it still has to look like you can't see past. */
function drawBare(
  pen: CanvasRenderingContext2D,
  random: Random,
  { leaves: [dark, middle] }: BiomeColours,
): void {
  const scrub = mix(dark, palette.bark, 0.45);
  fillBlob(pen, random, palette.shadow, MIDDLE + 5, MIDDLE + 7, 28);
  fillBlob(pen, random, css(brighten(scrub, 0.85)), MIDDLE, MIDDLE, 27);
  fillBlob(pen, random, css(mix(scrub, middle, 0.25)), MIDDLE - 3, MIDDLE - 3, 19);
  const branches = 5 + Math.floor(random() * 4);
  const turn = random() * Math.PI * 2;
  pen.lineCap = "round";
  for (const [colour, nudge, thickness] of [
    [css(brighten(palette.bark, 0.6)), 1.5, 1.25],
    [css(brighten(palette.bark, 1.7)), 0, 1],
  ] as const) {
    const grow = createRandom(branches * 7919 + Math.floor(turn * 1000));
    pen.strokeStyle = colour;
    for (let branch = 0; branch < branches; branch++) {
      const angle = turn + (branch / branches) * Math.PI * 2 + grow() * 0.5;
      drawBranch(pen, grow, MIDDLE + nudge, MIDDLE + nudge, angle, 15 + grow() * 7, 4 * thickness);
    }
  }
}

function drawBranch(
  pen: CanvasRenderingContext2D,
  random: Random,
  x: number,
  y: number,
  angle: number,
  length: number,
  thickness: number,
): void {
  const endX = x + Math.cos(angle) * length;
  const endY = y + Math.sin(angle) * length;
  pen.lineWidth = thickness;
  pen.beginPath();
  pen.moveTo(x, y);
  pen.lineTo(endX, endY);
  pen.stroke();
  if (thickness < 1.8) return;
  for (const side of [-1, 1]) {
    const fork = angle + side * (0.35 + random() * 0.4);
    drawBranch(pen, random, endX, endY, fork, length * 0.6, thickness * 0.55);
  }
}

/** A clump of bushes, sometimes with berries or blossom. */
function drawThicket(
  pen: CanvasRenderingContext2D,
  random: Random,
  { leaves: [dark, middle, light], flowers }: BiomeColours,
): void {
  const bushes = Array.from({ length: 4 + Math.floor(random() * 3) }, (_, index) => {
    const angle = index * 2.4 + random();
    const reach = index === 0 ? 0 : 11 + random() * 6;
    return {
      x: MIDDLE + Math.cos(angle) * reach,
      y: MIDDLE + Math.sin(angle) * reach,
      radius: 14 + random() * 5,
      colour: mix(dark, middle, 0.2 + random() * 0.6),
    };
  }).sort((a, b) => a.y - b.y);
  for (const { x, y, radius } of bushes) {
    fillBlob(pen, random, palette.shadow, x + 5, y + 6, radius);
  }
  const berries: Rgb | undefined = random() < 0.45 ? pickFrom(flowers, random()) : undefined;
  for (const { x, y, radius, colour } of bushes) {
    fillBlob(pen, random, css(brighten(colour, 0.8)), x, y, radius);
    fillBlob(pen, random, css(colour), x - 2, y - 2, radius * 0.75);
    fillBlob(pen, random, css(mix(colour, light, 0.6)), x - 4, y - 5, radius * 0.35);
    if (!berries) continue;
    pen.fillStyle = css(berries);
    for (let berry = 0; berry < 3; berry++) {
      pen.fillRect(x + (random() - 0.5) * radius, y + (random() - 0.5) * radius, 3, 3);
    }
  }
}
