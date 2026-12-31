import {
  type GameMap,
  pickFrom,
  pointNoise,
  type Random,
  smoothNoise,
  Tile,
  tileAt,
} from "@deadseed/shared";
import { type BiomeColours, palette } from "../../palette.ts";
import { brighten, css, mix, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";
import type { Place, Square, Terrain } from "./terrain.ts";

/** Grass and dirt roads, however cold, dry or wet. */
export const wilds: Terrain = {
  raggedness: 1,
  openGround: grassColour,
  road: ({ colours, x, y, seed }) =>
    brighten(colours.road, pointNoise(x >> 1, y >> 1, seed + Seed.RoadSpots) > 0.93 ? 0.8 : 1),
  details: { [Tile.Grass]: paintOnGrass, [Tile.Road]: paintOnRoad },
};

/** Drifts from dry to lush across the map, with ragged patches of each. */
function grassColour({ colours, seed, x, y, perTile }: Square): Rgb {
  const [tileX, tileY] = [x / perTile, y / perTile];
  const wide = smoothNoise(tileX / 7, tileY / 7, seed + Seed.GrassWide);
  const ragged = smoothNoise(tileX * 1.3, tileY * 1.3, seed + Seed.GrassRagged);
  const lushness = wide * 0.75 + ragged * 0.25;
  if (lushness > 0.56) {
    return mix(colours.grass, colours.lushGrass, Math.min(1, (lushness - 0.56) * 7));
  }
  if (lushness < 0.42) {
    return mix(colours.grass, colours.dryGrass, Math.min(1, (0.42 - lushness) * 7));
  }
  return colours.grass;
}

/** Plants grow in drifts, with bare stretches between them. */
function paintOnGrass({ pen, map, colours, x, y, random, spot }: Place): void {
  const growth = smoothNoise(x / 5, y / 5, map.artSeed + Seed.Tufts);
  const tufts = Math.floor(growth * 5 + random() * 1.5 - 1);
  for (let count = 0; count < tufts; count++) paintTuft(pen, random, colours, ...spot());
  if (smoothNoise(x / 4 + 50, y / 4, map.artSeed + Seed.Flowers) > 0.62) {
    const kind = pointNoise(x >> 2, y >> 2, map.artSeed + Seed.FlowerKind);
    paintFlowers(pen, random, pickFrom(colours.flowers, kind), ...spot());
  }
  if (random() < 0.09) paintStones(pen, random, ...spot());
  if (isNextTo(map, x, y, Tile.Water) && random() < 0.6) paintReeds(pen, random, ...spot());
}

function paintOnRoad({ pen, colours, random, spot }: Place): void {
  if (random() < 0.12) paintCrack(pen, random, colours.road, ...spot());
  if (random() < 0.07) paintStones(pen, random, ...spot());
  if (random() < 0.1) paintTuft(pen, random, colours, ...spot());
}

function paintTuft(
  pen: CanvasRenderingContext2D,
  random: Random,
  colours: BiomeColours,
  x: number,
  y: number,
): void {
  const base = random() < 0.25 ? colours.dryGrass : colours.lushGrass;
  const blades = 3 + Math.floor(random() * 4);
  pen.lineWidth = 1.6;
  for (let blade = 0; blade < blades; blade++) {
    const lean = (blade / (blades - 1) - 0.5) * 9 + random() * 2;
    pen.strokeStyle = css(brighten(base, 0.8 + random() * 0.55));
    pen.beginPath();
    pen.moveTo(x + lean * 0.3, y);
    pen.lineTo(x + lean, y - 4 - random() * 5);
    pen.stroke();
  }
}

function paintFlowers(
  pen: CanvasRenderingContext2D,
  random: Random,
  colour: Rgb,
  x: number,
  y: number,
): void {
  const count = 2 + Math.floor(random() * 4);
  for (let flower = 0; flower < count; flower++) {
    const left = x + (random() - 0.5) * 20;
    const top = y + (random() - 0.5) * 20;
    pen.fillStyle = css(brighten(colour, 0.8 + random() * 0.25));
    pen.fillRect(left - 2.5, top - 1, 5, 2);
    pen.fillRect(left - 1, top - 2.5, 2, 5);
  }
}

function paintStones(pen: CanvasRenderingContext2D, random: Random, x: number, y: number): void {
  const count = 1 + Math.floor(random() * 3);
  for (let stone = 0; stone < count; stone++) {
    const left = x + (random() - 0.5) * 16;
    const top = y + (random() - 0.5) * 16;
    const width = 2 + random() * 3;
    const shade = 0.75 + random() * 0.35;
    for (const [colour, nudge, size] of [
      [palette.shadow, 1.5, 1],
      [css(brighten(palette.stone, shade)), 0, 1],
      [css(brighten(palette.stone, shade * 1.25)), -0.7, 0.5],
    ] as const) {
      pen.fillStyle = colour;
      pen.beginPath();
      pen.ellipse(left + nudge, top + nudge, width * size, width * size * 0.75, 0, 0, Math.PI * 2);
      pen.fill();
    }
  }
}

function paintReeds(pen: CanvasRenderingContext2D, random: Random, x: number, y: number): void {
  const count = 3 + Math.floor(random() * 4);
  pen.lineWidth = 1.5;
  for (let reed = 0; reed < count; reed++) {
    const left = x + (random() - 0.5) * 14;
    const top = y - 7 - random() * 5;
    pen.strokeStyle = css(brighten(palette.reeds, 0.75 + random() * 0.4));
    pen.beginPath();
    pen.moveTo(left, y);
    pen.lineTo(left + 1.5, top);
    pen.stroke();
    pen.fillStyle = css(palette.bark);
    pen.fillRect(left + 0.5, top - 2, 2.2, 4);
  }
}

function paintCrack(
  pen: CanvasRenderingContext2D,
  random: Random,
  road: Rgb,
  startX: number,
  startY: number,
): void {
  pen.strokeStyle = css(brighten(road, 0.68));
  pen.lineWidth = 1.5;
  pen.beginPath();
  pen.moveTo(startX, startY);
  let [x, y, angle] = [startX, startY, random() * Math.PI * 2];
  for (let turn = 0; turn < 4; turn++) {
    angle += (random() - 0.5) * 1.6;
    x += Math.cos(angle) * 7;
    y += Math.sin(angle) * 7;
    pen.lineTo(x, y);
  }
  pen.stroke();
}

function isNextTo(map: GameMap, x: number, y: number, wanted: Tile): boolean {
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].some(([across = 0, down = 0]) => tileAt(map, x + across, y + down) === wanted);
}
