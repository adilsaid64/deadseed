import {
  type Area,
  type Building,
  type BuildingKind,
  contains,
  createRandom,
  type Doorway,
  type Furniture,
  type GameMap,
  hashText,
  LANDMARKS,
  pickFrom,
  type Random,
  Tile,
  type TileGrid,
  tuning,
} from "@deadseed/shared";
import { between } from "../random.ts";
import { BIOMES, type Biome } from "./biomes.ts";
import { construct } from "./buildings/construct.ts";
import { furnish } from "./buildings/furnish.ts";
import { landmarkNeeds, ORDINARY, plans } from "./buildings/plans.ts";
import { blocksWalking, distancesFrom } from "./distances.ts";
import { fill, getTile, grown, setTile } from "./grid.ts";
import { layeredNoise } from "./layeredNoise.ts";

interface GeneratedMap extends GameMap {
  readonly name: string;
}

/** The parts of a map that come from its seed. */
type Layout = Pick<GameMap, "size" | "tiles" | "buildings" | "doors" | "furniture">;

type Point = readonly [x: number, y: number];

const MOST_TRIES = 15;
/** As well as the landmarks. Any there is no room for are left out. */
const MOST_ORDINARY = 24;
/** Places to try for each building. */
const TRIES_EACH = 80;
/** Nothing is built this close to the edge of the map. */
const EDGE = 4;
/** The fewest tiles between two buildings. */
const GAP = 3;
const SMALLEST_SHARE_REACHABLE = 0.8;
/** The smallest walkable area allowed, as a share of the whole map. */
const SMALLEST_OPEN_SHARE = 1100 / (64 * 64);

const FIRST_NAMES = "Ash Black Cold Grim Hollow Raven Salt Thorn Wither Mill Crow Bram".split(" ");
const LAST_NAMES = "ford wick moor field haven well bridge gate stead mere".split(" ");

/** The same code always grows the same map. */
export function generateMap(code: string, size: number = tuning.world.sizeInTiles): GeneratedMap {
  const biome = BIOMES[hashText(`b${code}`) % BIOMES.length] ?? BIOMES[0];
  const nameRandom = createRandom(hashText(`n${code}`));
  const name = pickFrom(FIRST_NAMES, nameRandom()) + pickFrom(LAST_NAMES, nameRandom());

  for (let attempt = 0; ; attempt++) {
    const seed = hashText(attempt === 0 ? code : `${code}#${attempt}`);
    const layout = growLayout(seed, size, biome);
    if (attempt === MOST_TRIES - 1 || (isWellConnected(layout) && hasEveryLandmark(layout))) {
      return { ...layout, artSeed: hashText(`art/${code}`), biome: biome.id, name };
    }
  }
}

function growLayout(seed: number, size: number, biome: Biome): Layout {
  const random = createRandom(seed);
  const grid: TileGrid = { size, tiles: new Uint8Array(size * size) };
  growLakesAndWoods(grid, seed, biome, random);
  const townSquare = { x: size / 2 - 4, y: size / 2 - 4, width: 8, height: 8 };
  const buildings = placeBuildings(grid, townSquare, random);
  layRoads(grid, [townSquare, ...buildings], random);
  const doors: Doorway[] = [];
  const furniture: Furniture[] = buildings.flatMap((building, index) => {
    const inside = construct(grid, building, random);
    doors.push(...inside.doors.map((area) => ({ ...area, building: index })));
    return furnish(grid, building, inside.rooms, random);
  });
  growBorder(grid);
  return { ...grid, buildings, doors, furniture };
}

function growLakesAndWoods(grid: TileGrid, seed: number, biome: Biome, random: Random): void {
  for (let y = 0; y < grid.size; y++) {
    for (let x = 0; x < grid.size; x++) {
      const height = layeredNoise(x / 13, y / 13, seed);
      const moisture = layeredNoise(x / 8 + 90, y / 8, seed + 99);
      if (height < biome.waterLevel) setTile(grid, x, y, Tile.Water);
      else if ((moisture > biome.woodLevel && random() < 0.55) || random() < 0.02)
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

function growBorder(grid: TileGrid): void {
  const { size } = grid;
  fill(grid, { x: 0, y: 0, width: size, height: 2 }, Tile.Tree);
  fill(grid, { x: 0, y: size - 2, width: size, height: 2 }, Tile.Tree);
  fill(grid, { x: 0, y: 0, width: 2, height: size }, Tile.Tree);
  fill(grid, { x: size - 2, y: 0, width: 2, height: size }, Tile.Tree);
}

function isWellConnected(grid: TileGrid): boolean {
  const middle = grid.size / 2;
  const distances = distancesFrom(grid, [middle * grid.size + middle], blocksWalking);
  let open = 0;
  let reachable = 0;
  grid.tiles.forEach((tile, index) => {
    if (blocksWalking(tile as Tile)) return;
    open++;
    if (distances[index] !== -1) reachable++;
  });
  return (
    reachable / open >= SMALLEST_SHARE_REACHABLE &&
    reachable >= SMALLEST_OPEN_SHARE * grid.tiles.length
  );
}

function hasEveryLandmark({ buildings, furniture }: Layout): boolean {
  return LANDMARKS.every((landmark) => {
    const building = buildings.find(({ kind }) => kind === landmark);
    return (
      building &&
      furniture.some(
        ({ kind, x, y }) => kind === landmarkNeeds[landmark] && contains(building, x, y),
      )
    );
  });
}

function centreOf({ x, y, width, height }: Area): Point {
  return [x + (width >> 1), y + (height >> 1)];
}
