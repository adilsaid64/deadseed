import { createRandom, hashText, type Random } from "../random.ts";
import { world } from "../tuning.ts";
import { BIOMES, type Biome } from "./biomes.ts";
import { layeredNoise } from "./noise.ts";
import { blocksWalking, Tile, type TileGrid, walkingDistances } from "./tiles.ts";

export interface GameMap extends TileGrid {
  /** The same code always grows the same map. Browsers are told it, so it must not decide secrets. */
  readonly code: string;
  /** For drawing details that every player should see the same. */
  readonly seed: number;
  readonly biome: Biome;
  readonly name: string;
}

interface Building {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isTownSquare: boolean;
}

type Point = readonly [x: number, y: number];

const MOST_TRIES = 15;
const MOST_BUILDINGS = 15;
const SMALLEST_SHARE_REACHABLE = 0.8;
/** The smallest walkable area allowed, as a share of the whole map. */
const SMALLEST_OPEN_SHARE = 1100 / (64 * 64);

const FIRST_NAMES = "Ash Black Cold Grim Hollow Raven Salt Thorn Wither Mill Crow Bram".split(" ");
const LAST_NAMES = "ford wick moor field haven well bridge gate stead mere".split(" ");

export function generateMap(code: string, size: number = world.sizeInTiles): GameMap {
  const biome = pick(BIOMES, hashText(`b${code}`));
  const nameRandom = createRandom(hashText(`n${code}`));
  const name =
    pick(FIRST_NAMES, Math.floor(nameRandom() * FIRST_NAMES.length)) +
    pick(LAST_NAMES, Math.floor(nameRandom() * LAST_NAMES.length));

  for (let attempt = 0; ; attempt++) {
    const seed = hashText(attempt === 0 ? code : `${code}#${attempt}`);
    const grid = growTiles(seed, size, biome);
    if (attempt === MOST_TRIES - 1 || isWellConnected(grid)) {
      return { ...grid, code, seed, biome, name };
    }
  }
}

function growTiles(seed: number, size: number, biome: Biome): TileGrid {
  const random = createRandom(seed);
  const grid: TileGrid = { size, tiles: new Uint8Array(size * size) };
  growLakesAndWoods(grid, seed, biome, random);
  const buildings = placeBuildings(grid, random);
  layRoads(grid, buildings, random);
  for (const building of buildings) {
    if (!building.isTownSquare) raiseWalls(grid, building, random);
  }
  growBorder(grid);
  return grid;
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

function placeBuildings(grid: TileGrid, random: Random): Building[] {
  const middle = grid.size / 2;
  const buildings: Building[] = [
    { x: middle - 4, y: middle - 4, width: 8, height: 8, isTownSquare: true },
  ];
  for (let tries = 0; tries < 260 && buildings.length < MOST_BUILDINGS; tries++) {
    const width = Math.floor(6 + random() * 6);
    const height = Math.floor(6 + random() * 5);
    const x = Math.floor(4 + random() * (grid.size - width - 8));
    const y = Math.floor(4 + random() * (grid.size - height - 8));
    const building = { x, y, width, height, isTownSquare: false };
    if (buildings.some((other) => isTooClose(building, other))) continue;
    if (getTile(grid, ...centreOf(building)) === Tile.Water) continue;
    buildings.push(building);
  }
  for (const { x, y, width, height, isTownSquare } of buildings) {
    fill(grid, x - 1, y - 1, width + 2, height + 2, isTownSquare ? Tile.Road : Tile.Grass);
  }
  return buildings;
}

function isTooClose(a: Building, b: Building): boolean {
  const gap = 3;
  return (
    a.x < b.x + b.width + gap &&
    b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap &&
    b.y < a.y + a.height + gap
  );
}

/** Joins each building to the nearest one placed before it. Over water, the road is a bridge. */
function layRoads(grid: TileGrid, buildings: readonly Building[], random: Random): void {
  buildings.forEach((building, index) => {
    const [startX, startY] = centreOf(building);
    const distanceTo = ([x, y]: Point): number => Math.abs(x - startX) + Math.abs(y - startY);
    const [nearest] = buildings
      .slice(0, index)
      .map(centreOf)
      .sort((a, b) => distanceTo(a) - distanceTo(b));
    if (!nearest) return;

    let [x, y] = [startX, startY];
    const [endX, endY] = nearest;
    const layAcross = (): void => {
      for (; x !== endX; x += Math.sign(endX - x)) fill(grid, x, y, 2, 2, Tile.Road);
    };
    const layDown = (): void => {
      for (; y !== endY; y += Math.sign(endY - y)) fill(grid, x, y, 2, 2, Tile.Road);
    };
    if (random() < 0.5) {
      layAcross();
      layDown();
    } else {
      layDown();
      layAcross();
    }
    fill(grid, x, y, 2, 2, Tile.Road);
  });
}

/** Wherever a road crosses a wall it leaves a doorway, and a few bricks are missing. */
function raiseWalls(grid: TileGrid, building: Building, random: Random): void {
  const { x: left, y: top, width, height } = building;
  const right = left + width - 1;
  const bottom = top + height - 1;
  const doorX = left + 1 + Math.floor(random() * (width - 3));
  const doorY = random() < 0.5 ? top : bottom;
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const isEdge = x === left || y === top || x === right || y === bottom;
      const isDoor = y === doorY && (x === doorX || x === doorX + 1);
      const isWall = isEdge && getTile(grid, x, y) !== Tile.Road && !isDoor && random() > 0.06;
      setTile(grid, x, y, isWall ? Tile.Wall : Tile.Floor);
    }
  }
  if (width > 8) {
    const dividerX = left + Math.floor(width / 2) - 1;
    for (let y = top + 1; y < top + Math.floor(height / 2) - 1; y++) {
      setTile(grid, dividerX, y, Tile.Wall);
    }
  }
}

function growBorder(grid: TileGrid): void {
  const { size } = grid;
  fill(grid, 0, 0, size, 2, Tile.Tree);
  fill(grid, 0, size - 2, size, 2, Tile.Tree);
  fill(grid, 0, 0, 2, size, Tile.Tree);
  fill(grid, size - 2, 0, 2, size, Tile.Tree);
}

function isWellConnected(grid: TileGrid): boolean {
  const middle = grid.size / 2;
  const distances = walkingDistances(grid, middle, middle);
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

function centreOf(building: Building): Point {
  return [building.x + (building.width >> 1), building.y + (building.height >> 1)];
}

function getTile(grid: TileGrid, x: number, y: number): Tile {
  return grid.tiles[y * grid.size + x] as Tile;
}

function setTile(grid: TileGrid, x: number, y: number, tile: Tile): void {
  grid.tiles[y * grid.size + x] = tile;
}

function fill(grid: TileGrid, x: number, y: number, w: number, h: number, tile: Tile): void {
  for (let row = y; row < y + h; row++) {
    for (let column = x; column < x + w; column++) setTile(grid, column, row, tile);
  }
}

function pick<T>(items: readonly T[], index: number): T {
  const item = items[index % items.length];
  if (item === undefined) throw new Error("Can't pick from an empty list");
  return item;
}
