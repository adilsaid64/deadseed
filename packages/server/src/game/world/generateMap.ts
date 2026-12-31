import {
  contains,
  createRandom,
  type Doorway,
  type Furniture,
  type GameMap,
  hashText,
  LANDMARKS,
  pickFrom,
  Tile,
  type TileGrid,
  tuning,
} from "@deadseed/shared";
import { type Biome, biomeOf } from "./biomes.ts";
import { construct } from "./buildings/construct.ts";
import { furnish } from "./buildings/furnish.ts";
import { landmarkNeeds } from "./buildings/plans.ts";
import { blocksWalking, distancesFrom } from "./distances.ts";
import { fill } from "./grid.ts";
import { BORDER } from "./layouts/layOut.ts";

interface GeneratedMap extends GameMap {
  readonly name: string;
}

/** The parts of a map that come from its seed. */
type Layout = Pick<GameMap, "size" | "tiles" | "buildings" | "doors" | "furniture">;

const MOST_TRIES = 15;
const SMALLEST_SHARE_REACHABLE = 0.8;
/** The smallest walkable area allowed, as a share of the whole map. */
const SMALLEST_OPEN_SHARE = 1100 / (64 * 64);

const FIRST_NAMES = "Ash Black Cold Grim Hollow Raven Salt Thorn Wither Mill Crow Bram".split(" ");
const LAST_NAMES = "ford wick moor field haven well bridge gate stead mere".split(" ");

/** The same code always grows the same map. */
export function generateMap(code: string, size: number = tuning.world.sizeInTiles): GeneratedMap {
  const biome = biomeOf(code);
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
  const { buildings, furniture: outside } = biome.layOut(grid, seed, random);
  const doors: Doorway[] = [];
  const inside: Furniture[] = buildings.flatMap((building, index) => {
    const { rooms, doors: own } = construct(grid, building, random);
    doors.push(...own.map((area) => ({ ...area, building: index })));
    return furnish(grid, building, rooms, random);
  });
  growBorder(grid);
  return { ...grid, buildings, doors, furniture: [...inside, ...outside] };
}

function growBorder(grid: TileGrid): void {
  const { size } = grid;
  for (const start of [0, size - BORDER]) {
    fill(grid, { x: 0, y: start, width: size, height: BORDER }, Tile.Tree);
    fill(grid, { x: start, y: 0, width: BORDER, height: size }, Tile.Tree);
  }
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
