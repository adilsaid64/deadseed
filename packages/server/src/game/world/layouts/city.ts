import {
  type Area,
  type Building,
  contains,
  type Furniture,
  FurnitureKind,
  LANDMARKS,
  type Landmark,
  pickFrom,
  type Random,
  Tile,
  type TileGrid,
} from "@deadseed/shared";
import { between, type Range } from "../../random.ts";
import { biggestFirst } from "../buildings/construct.ts";
import { randomPlaces } from "../buildings/places.ts";
import { ORDINARY, plans } from "../buildings/plans.ts";
import { fill, getTile, grown, tilesIn } from "../grid.ts";
import { townSquareArea } from "../places.ts";
import { BORDER, type LayOut } from "./layOut.ts";

/** Everything here is in tiles. */
const RING_ROAD = 2;
/** The two that cross in the middle. */
const AVENUE = 4;
/** Between a road or the canal and the buildings beside it. */
const PAVEMENT = 1;
/** Between two buildings, where there is only room to walk. */
const ALLEY = 2;
/** A road, with pavement on both sides. */
const STREET = 4;
const CANAL = 4;
/** From the middle of the map to the nearer bank. It runs along one side of the town square. */
const CANAL_FROM_MIDDLE = 5;
/** Any less is no use for a building. */
const SMALLEST_LOT = { width: 8, height: 7 };
/** The share of lots left open. */
const EMPTY_LOTS = 0.06;
/** Buildings that aren't bases fill their lots, or come this close to it. */
const SPARE_ROOM = 2;

/** What stands in the open, and the share of all tiles where one is tried for. Big things go first. */
const CLUTTER = [
  { kind: FurnitureKind.Car, share: 0.015 },
  { kind: FurnitureKind.Planter, share: 0.012 },
  { kind: FurnitureKind.Barrier, share: 0.012 },
] as const;
/** The same, for things too tall to see past. */
const TALL_SHARE = 0.05;

/**
 * Blocks of buildings packed between straight streets, with a canal along one side of the middle.
 * You can see a long way down a street, and hardly at all from an alley.
 */
export const city: LayOut = (grid, _seed, random) => {
  const canal = pickCanal(grid, random);
  fill(grid, everywhere(grid), Tile.Grass);
  fill(grid, canal, Tile.Water);
  // After the canal, so that they cross it on bridges.
  for (const road of mainRoads(grid)) fill(grid, road, Tile.Road);
  fill(grid, townSquareArea(grid), Tile.Road);

  const quarters = shuffled(quartersOf(grid), random);
  const buildings = LANDMARKS.flatMap((landmark, index) => {
    const quarter = quarters[index];
    if (!quarter) return [];
    const block = besideStrip(quarter, grown(canal, PAVEMENT));
    return buildAround(grid, block, landmark, random);
  });
  return { buildings, furniture: scatterClutter(grid, buildings, random) };
};

function everywhere({ size }: TileGrid): Area {
  return { x: 0, y: 0, width: size, height: size };
}

/** Straight across the whole map, on any side of the middle. */
function pickCanal({ size }: TileGrid, random: Random): Area {
  const start =
    random() < 0.5 ? size / 2 + CANAL_FROM_MIDDLE : size / 2 - CANAL_FROM_MIDDLE - CANAL;
  return random() < 0.5
    ? { x: 0, y: start, width: size, height: CANAL }
    : { x: start, y: 0, width: CANAL, height: size };
}

/** One all the way round the edge, and two that cross in the middle. */
function mainRoads({ size }: TileGrid): Area[] {
  const length = size - BORDER * 2;
  return [
    { start: BORDER, width: RING_ROAD },
    { start: (size - AVENUE) / 2, width: AVENUE },
    { start: size - BORDER - RING_ROAD, width: RING_ROAD },
  ].flatMap(({ start, width }) => [
    { x: BORDER, y: start, width: length, height: width },
    { x: start, y: BORDER, width, height: length },
  ]);
}

/** The land between the main roads, less some pavement. None of it is in the town square. */
function quartersOf(grid: TileGrid): Area[] {
  const { x: squareStart, width } = townSquareArea(grid);
  const near = BORDER + RING_ROAD + PAVEMENT;
  const far = squareStart + width;
  const side = squareStart - near;
  return [near, far].flatMap((y) => [near, far].map((x) => ({ x, y, width: side, height: side })));
}

/** The biggest part of a block that is clear of a strip right across the map. */
function besideStrip(block: Area, strip: Area): Area {
  const [right, bottom] = [block.x + block.width, block.y + block.height];
  const x = Math.max(block.x, strip.x + strip.width);
  const y = Math.max(block.y, strip.y + strip.height);
  const parts = [
    { ...block, width: Math.min(right, strip.x) - block.x },
    { ...block, x, width: right - x },
    { ...block, height: Math.min(bottom, strip.y) - block.y },
    { ...block, y, height: bottom - y },
  ].filter(({ width, height }) => width > 0 && height > 0);
  return biggestFirst(parts)[0] ?? block;
}

/** Puts a landmark in one corner of a block, and other buildings in the rest of it. */
function buildAround(grid: TileGrid, block: Area, kind: Landmark, random: Random): Building[] {
  const { width, height } = landmarkSize(block, kind, random);
  const isRight = random() < 0.5;
  const isBottom = random() < 0.5;
  const landmark = {
    kind,
    x: isRight ? block.x + block.width - width : block.x,
    y: isBottom ? block.y + block.height - height : block.y,
    width,
    height,
  };
  const beside = {
    x: isRight ? block.x : block.x + width + ALLEY,
    y: landmark.y,
    width: block.width - width - ALLEY,
    height,
  };
  const beyond = {
    x: block.x,
    y: isBottom ? block.y : block.y + height + STREET,
    width: block.width,
    height: block.height - height - STREET,
  };
  if (beyond.height >= SMALLEST_LOT.height) {
    layStreet(grid, block, isBottom ? landmark.y - STREET : landmark.y + height);
  }
  return [landmark, ...fillLots(beside, random), ...fillLots(beyond, random)];
}

/** Leaves room for its neighbours, if there is enough to share. */
function landmarkSize(block: Area, kind: Landmark, random: Random): Pick<Area, "width" | "height"> {
  const pick = ([least, most]: Range, length: number, forOthers: number): number => {
    const shared = length - forOthers;
    return between([least, Math.min(most, shared >= least ? shared : length)], random);
  };
  const { width, height } = plans[kind];
  return {
    width: pick(width, block.width, ALLEY + SMALLEST_LOT.width),
    height: pick(height, block.height, STREET + SMALLEST_LOT.height),
  };
}

/** From one side of a block to the other, and over the pavement at each end to meet the roads. */
function layStreet(grid: TileGrid, block: Area, top: number): void {
  const road = {
    x: block.x - PAVEMENT,
    y: top + PAVEMENT,
    width: block.width + PAVEMENT * 2,
    height: STREET - PAVEMENT * 2,
  };
  fill(grid, road, Tile.Road);
}

/** Cuts a block into lots with alleys between them, and builds on most. */
function fillLots(block: Area, random: Random): Building[] {
  const { x, y, width, height } = block;
  const left = cut(width, SMALLEST_LOT.width, random);
  if (left) {
    const right = { ...block, x: x + left + ALLEY, width: width - left - ALLEY };
    return [...fillLots({ ...block, width: left }, random), ...fillLots(right, random)];
  }
  const top = cut(height, SMALLEST_LOT.height, random);
  if (top) {
    const bottom = { ...block, y: y + top + ALLEY, height: height - top - ALLEY };
    return [...fillLots({ ...block, height: top }, random), ...fillLots(bottom, random)];
  }
  return buildOn(block, random);
}

/** Where to put an alley, or nothing if there is no room for a lot on each side of one. */
function cut(length: number, smallest: number, random: Random): number | undefined {
  const most = length - ALLEY - smallest;
  return most >= smallest ? between([smallest, most], random) : undefined;
}

function buildOn(lot: Area, random: Random): Building[] {
  const possible = ORDINARY.filter((kind) => {
    const { width, height } = plans[kind];
    return width[0] <= lot.width && height[0] <= lot.height;
  });
  if (possible.length === 0 || random() < EMPTY_LOTS) return [];
  const kind = pickFrom(possible, random());
  const fitted = ([least, most]: Range, space: number): number => {
    const biggest = Math.min(most, space);
    return between([Math.max(least, biggest - SPARE_ROOM), biggest], random);
  };
  const width = fitted(plans[kind].width, lot.width);
  const height = fitted(plans[kind].height, lot.height);
  const x = lot.x + between([0, lot.width - width], random);
  const y = lot.y + between([0, lot.height - height], random);
  return [{ kind, x, y, width, height }];
}

function scatterClutter(
  grid: TileGrid,
  buildings: readonly Building[],
  random: Random,
): Furniture[] {
  const inside = grown(everywhere(grid), -BORDER);
  const kept = [townSquareArea(grid), ...buildings];
  // With clear ground all the way round, nothing can ever block the way.
  const isClear = (area: Area): boolean =>
    [...tilesIn(grown(area, 1))].every(
      ([x, y]) =>
        contains(inside, x, y) &&
        isOpenGround(getTile(grid, x, y)) &&
        !kept.some((each) => contains(each, x, y)),
    );
  const tries = (share: number): number => Math.round(share * grid.tiles.length);

  const furniture: Furniture[] = [];
  for (const { kind, share } of CLUTTER) {
    for (const piece of randomPlaces(inside, kind, tries(share), random)) {
      if (!isClear(piece)) continue;
      fill(grid, piece, Tile.Furniture);
      furniture.push(piece);
    }
  }
  for (let count = 0; count < tries(TALL_SHARE); count++) {
    const x = inside.x + Math.floor(random() * inside.width);
    const y = inside.y + Math.floor(random() * inside.height);
    const place = { x, y, width: 1, height: 1 };
    if (isClear(place)) fill(grid, place, Tile.Tree);
  }
  return furniture;
}

function isOpenGround(tile: Tile): boolean {
  return tile === Tile.Grass || tile === Tile.Road;
}

function shuffled<T>(things: readonly T[], random: Random): T[] {
  const left = [...things];
  return things.flatMap(() => left.splice(Math.floor(random() * left.length), 1));
}
