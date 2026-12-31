import {
  type Area,
  type Building,
  type BuildingKind,
  LANDMARKS,
  pickFrom,
  type Random,
  Tile,
  type TileGrid,
} from "@deadseed/shared";
import { between } from "../../random.ts";
import { ORDINARY, plans } from "../buildings/plans.ts";
import { fill, getTile, grown, setTile } from "../grid.ts";
import { layeredNoise } from "../layeredNoise.ts";
import { townSquareArea } from "../places.ts";
import type { LayOut } from "./layOut.ts";

/** Both are from 0 to 1. */
interface Wildness {
  /** Higher means more and bigger lakes. */
  readonly waterLevel: number;
  /** Higher means fewer woods. */
  readonly woodLevel: number;
}

type Point = readonly [x: number, y: number];

/** As well as the landmarks. Any there is no room for are left out. */
const MOST_ORDINARY = 24;
/** Places to try for each building. */
const TRIES_EACH = 80;
/** Nothing is built this close to the edge of the map. */
const EDGE = 4;
/** The fewest tiles between two buildings. */
const GAP = 3;

/** Lakes and woods, with buildings dotted about and roads winding between them. */
export function countryside(wildness: Wildness): LayOut {
  return (grid, seed, random) => {
    growLakesAndWoods(grid, wildness, seed, random);
    const townSquare = townSquareArea(grid);
    const buildings = placeBuildings(grid, townSquare, random);
    layRoads(grid, [townSquare, ...buildings], random);
    return { buildings, furniture: [] };
  };
}

function growLakesAndWoods(
  grid: TileGrid,
  { waterLevel, woodLevel }: Wildness,
  seed: number,
  random: Random,
): void {
  for (let y = 0; y < grid.size; y++) {
    for (let x = 0; x < grid.size; x++) {
      const height = layeredNoise(x / 13, y / 13, seed);
      const moisture = layeredNoise(x / 8 + 90, y / 8, seed + 99);
      if (height < waterLevel) setTile(grid, x, y, Tile.Water);
      else if ((moisture > woodLevel && random() < 0.55) || random() < 0.02)
        setTile(grid, x, y, Tile.Tree);
      else setTile(grid, x, y, Tile.Grass);
    }
  }
}

/** Landmarks go first, while there is still room for them, each in its own quarter of the map. */
function placeBuildings(grid: TileGrid, townSquare: Area, random: Random): Building[] {
  const buildings: Building[] = [];
  const place = (kind: BuildingKind, within: Area): void => {
    const { width, height } = plans[kind];
    const size = { width: between(width, random), height: between(height, random) };
    const area = findRoom(grid, size, within, [townSquare, ...buildings], random);
    if (area) buildings.push({ kind, ...area });
  };

  const quarters = quartersOf(grid);
  for (const landmark of LANDMARKS) {
    const [quarter] = quarters.splice(Math.floor(random() * quarters.length), 1);
    if (quarter) place(landmark, quarter);
  }
  const everywhere = {
    x: EDGE,
    y: EDGE,
    width: grid.size - EDGE * 2,
    height: grid.size - EDGE * 2,
  };
  for (let count = 0; count < MOST_ORDINARY; count++) {
    place(pickFrom(ORDINARY, random()), everywhere);
  }

  fill(grid, grown(townSquare, 1), Tile.Road);
  for (const building of buildings) fill(grid, grown(building, 1), Tile.Grass);
  return buildings;
}

function quartersOf({ size }: TileGrid): Area[] {
  const half = size / 2;
  const side = half - EDGE;
  return [EDGE, half].flatMap((y) =>
    [EDGE, half].map((x) => ({ x, y, width: side, height: side })),
  );
}

function findRoom(
  grid: TileGrid,
  { width, height }: Pick<Area, "width" | "height">,
  within: Area,
  taken: readonly Area[],
  random: Random,
): Area | undefined {
  for (let tries = 0; tries < TRIES_EACH; tries++) {
    const x = within.x + Math.floor(random() * (within.width - width + 1));
    const y = within.y + Math.floor(random() * (within.height - height + 1));
    const area = { x, y, width, height };
    if (taken.some((other) => isTooClose(area, other))) continue;
    if (getTile(grid, ...centreOf(area)) !== Tile.Water) return area;
  }
  return undefined;
}

function isTooClose(a: Area, b: Area): boolean {
  return (
    a.x < b.x + b.width + GAP &&
    b.x < a.x + a.width + GAP &&
    a.y < b.y + b.height + GAP &&
    b.y < a.y + a.height + GAP
  );
}

/** Joins each place to the nearest one placed before it. Over water, the road is a bridge. */
function layRoads(grid: TileGrid, places: readonly Area[], random: Random): void {
  places.forEach((place, index) => {
    const [startX, startY] = centreOf(place);
    const distanceTo = ([x, y]: Point): number => Math.abs(x - startX) + Math.abs(y - startY);
    const [nearest] = places
      .slice(0, index)
      .map(centreOf)
      .sort((a, b) => distanceTo(a) - distanceTo(b));
    if (!nearest) return;

    let [x, y] = [startX, startY];
    const [endX, endY] = nearest;
    const layAcross = (): void => {
      for (; x !== endX; x += Math.sign(endX - x))
        fill(grid, { x, y, width: 2, height: 2 }, Tile.Road);
    };
    const layDown = (): void => {
      for (; y !== endY; y += Math.sign(endY - y))
        fill(grid, { x, y, width: 2, height: 2 }, Tile.Road);
    };
    if (random() < 0.5) {
      layAcross();
      layDown();
    } else {
      layDown();
      layAcross();
    }
    fill(grid, { x, y, width: 2, height: 2 }, Tile.Road);
  });
}

function centreOf({ x, y, width, height }: Area): Point {
  return [x + (width >> 1), y + (height >> 1)];
}
