import {
  createRandom,
  type GameMap,
  pickFrom,
  pointNoise,
  type Random,
  smoothNoise,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import { type BiomeColours, palette } from "../../palette.ts";
import { brighten, css, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";
import { forEachTile } from "./forEachTile.ts";

const { tileSize } = tuning.world;

/**
 * Scatters small things over the ground. They are all low and flat, because you can walk over them
 * and see past them. Anything that could hide someone has to be a tree.
 */
export function paintGroundDetails(
  pen: CanvasRenderingContext2D,
  map: GameMap,
  colours: BiomeColours,
): void {
  forEachTile(map, ({ tile, x, y, left, top }) => {
    const paint = PAINT_ON[tile];
    if (!paint) return;
    const random = createRandom(map.artSeed ^ Math.imul(y * map.size + x + 1, 2654435761));
    const spot = (): [number, number] => [
      left + (0.1 + random() * 0.8) * tileSize,
      top + (0.1 + random() * 0.8) * tileSize,
    ];
    paint({ pen, map, colours, x, y, random, spot });
  });
}

/** One tile to decorate. */
interface Place {
  readonly pen: CanvasRenderingContext2D;
  readonly map: GameMap;
  readonly colours: BiomeColours;
  readonly x: number;
  readonly y: number;
  readonly random: Random;
  /** Somewhere on the tile, different each time. */
  readonly spot: () => [x: number, y: number];
}

const PAINT_ON: Readonly<Partial<Record<Tile, (place: Place) => void>>> = {
  [Tile.Grass]: paintOnGrass,
  [Tile.Road]: paintOnRoad,
  [Tile.Water]: paintOnWater,
};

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

function paintOnWater({ pen, colours, random, spot }: Place): void {
  if (random() < 0.14) paintRipple(pen, random, colours.water, ...spot());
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

function paintRipple(
  pen: CanvasRenderingContext2D,
  random: Random,
  water: Rgb,
  x: number,
  y: number,
): void {
  pen.fillStyle = css(brighten(water, 1.25));
  const width = 8 + random() * 10;
  pen.fillRect(x - width / 2, y, width, 2);
  pen.fillRect(x - width / 2 + 5, y + 5, width * 0.6, 2);
}

function isNextTo(map: GameMap, x: number, y: number, wanted: Tile): boolean {
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].some(([across = 0, down = 0]) => tileAt(map, x + across, y + down) === wanted);
}
