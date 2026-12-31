import { type GameMap, pointNoise, smoothNoise, Tile, tileAt, tuning } from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { brighten, css, mix, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";
import type { Place, Square, Terrain } from "./terrain.ts";

const { tileSize } = tuning.world;
const { street } = palette;

/** Wide enough to have lines down the middle and places to cross. In tiles, like all of these. */
const AVENUE = 4;
/** Anything wider is a junction or a square. */
const WIDEST_ROAD = 5;
/** Where to stop measuring. */
const FURTHEST = 12;
/** From 0 to 1. Higher means fewer puddles. */
const DRY_BELOW = 0.66;

/** Paving slabs, and tarmac that is wet from the rain. */
export const streets: Terrain = {
  raggedness: 0,
  openGround: slabColour,
  road: tarmacColour,
  details: { [Tile.Grass]: paintOnPavement, [Tile.Road]: paintOnTarmac },
};

/** Two rows to a tile, each starting half a slab further along than the last. */
function slabColour({ colours, seed, x, y, perTile }: Square): Rgb {
  const deep = perTile / 2;
  const row = Math.floor(y / deep);
  const along = x + (row % 2) * deep;
  if (y % deep === 0 || along % perTile === 0) return brighten(colours.grass, 0.82);
  const shade = pointNoise(Math.floor(along / perTile), row, seed + Seed.GrassRagged);
  return mix(colours.lushGrass, colours.dryGrass, shade);
}

/** Puddles are grey with streaks of neon, and never blue like water that you could swim in. */
function tarmacColour({ colours, seed, x, y, perTile }: Square): Rgb {
  const [across, down] = [x / perTile, y / perTile];
  const wetness =
    smoothNoise(across / 1.6, down / 1.6, seed + Seed.Puddles) * 0.8 +
    smoothNoise(across * 2, down * 2, seed + Seed.Puddles) * 0.2;
  if (wetness < DRY_BELOW) {
    const isSpot = pointNoise(x, y, seed + Seed.RoadSpots) > 0.94;
    return brighten(colours.road, isSpot ? 1.18 : 1);
  }
  const hue = smoothNoise(across / 4, down / 4, seed + Seed.PuddleLight);
  const light = mix(palette.neon.others[1], palette.neon.others[0], hue);
  const depth = Math.min(1, (wetness - DRY_BELOW) * 9);
  // Broken into streaks, the way wet ground reflects.
  const isStreak = pointNoise(x >> 2, y, seed + Seed.PuddleLight) > 0.8;
  return mix(mix(colours.road, street.puddle, depth), light, isStreak ? depth * 0.35 : 0.04);
}

function paintOnPavement({ pen, map, x, y, left, top, random, spot }: Place): void {
  const isRoad = (across: number, down: number): boolean =>
    tileAt(map, x + across, y + down) === Tile.Road;
  pen.fillStyle = css(street.kerb);
  if (isRoad(0, -1)) pen.fillRect(left, top, tileSize, 4);
  if (isRoad(0, 1)) pen.fillRect(left, top + tileSize - 4, tileSize, 4);
  if (isRoad(-1, 0)) pen.fillRect(left, top, 4, tileSize);
  if (isRoad(1, 0)) pen.fillRect(left + tileSize - 4, top, 4, tileSize);
  if (random() < 0.12) paintLitter(pen, random, ...spot());
}

function paintOnTarmac({ pen, map, x, y, left, top, random, spot }: Place): void {
  const across = roadThrough(map, x, y, 1, 0);
  const down = roadThrough(map, x, y, 0, 1);
  const isJunctionAt = (tileX: number, tileY: number): boolean =>
    roadThrough(map, tileX, tileY, 1, 0).length > WIDEST_ROAD &&
    roadThrough(map, tileX, tileY, 0, 1).length > WIDEST_ROAD;
  if (across.length === AVENUE && down.length > WIDEST_ROAD) {
    const isCrossing = isJunctionAt(x, y - 1) || isJunctionAt(x, y + 1);
    paintMarkings({ pen, isCrossing, isMiddle: across.before === AVENUE / 2, left, top });
  } else if (down.length === AVENUE && across.length > WIDEST_ROAD) {
    const isCrossing = isJunctionAt(x - 1, y) || isJunctionAt(x + 1, y);
    pen.save();
    // The same, turned on its side.
    pen.transform(0, 1, 1, 0, left, top);
    paintMarkings({ pen, isCrossing, isMiddle: down.before === AVENUE / 2, left: 0, top: 0 });
    pen.restore();
  }
  if (random() < 0.02) paintManhole(pen, left + tileSize / 2, top + tileSize / 2);
  if (random() < 0.05) paintLitter(pen, random, ...spot());
}

/** How far a road reaches either side of a tile, along one line. Cars on it don't count as its end. */
function roadThrough(
  map: GameMap,
  x: number,
  y: number,
  across: number,
  down: number,
): { readonly before: number; readonly length: number } {
  const reach = (direction: number): number => {
    let steps = 0;
    while (steps < FURTHEST) {
      const next = direction * (steps + 1);
      const tile = tileAt(map, x + across * next, y + down * next);
      if (tile !== Tile.Road && tile !== Tile.Furniture) break;
      steps++;
    }
    return steps;
  };
  const before = reach(-1);
  return { before, length: before + 1 + reach(1) };
}

interface Markings {
  readonly pen: CanvasRenderingContext2D;
  readonly isCrossing: boolean;
  /** Whether its left edge is the middle of the road. */
  readonly isMiddle: boolean;
  readonly left: number;
  readonly top: number;
}

/** For a road that runs from top to bottom. */
function paintMarkings({ pen, isCrossing, isMiddle, left, top }: Markings): void {
  pen.fillStyle = css(street.marking);
  pen.globalAlpha = 0.55;
  if (isCrossing) {
    for (const x of [3, 23]) pen.fillRect(left + x, top + 5, 12, tileSize - 10);
  } else if (isMiddle) {
    pen.fillRect(left - 2, top + 9, 4, 22);
  }
  pen.globalAlpha = 1;
}

function paintManhole(pen: CanvasRenderingContext2D, x: number, y: number): void {
  fillOval(pen, css(brighten(street.metal, 1.9)), x, y, 12);
  fillOval(pen, css(street.metal), x, y, 10);
  pen.fillStyle = css(brighten(street.metal, 1.6));
  for (const line of [-5, -1, 3]) pen.fillRect(x - 6, y + line, 12, 2);
}

function paintLitter(
  pen: CanvasRenderingContext2D,
  random: () => number,
  x: number,
  y: number,
): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(random() * Math.PI);
  pen.fillStyle = css(brighten(street.litter, 0.6 + random() * 0.4));
  pen.fillRect(-3, -2, 4 + random() * 4, 3 + random() * 3);
  pen.restore();
}
