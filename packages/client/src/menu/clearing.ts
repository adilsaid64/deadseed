import {
  type Area,
  BIOME_IDS,
  BuildingKind,
  contains,
  createRandom,
  Facing,
  FurnitureKind,
  type GameMap,
  type Point,
  pickFrom,
  smoothNoise,
  Tile,
  tuning,
} from "@deadseed/shared";
import { SCENERY } from "../art/world/scenery.ts";

/** Big enough to fill a very wide window. */
const SIZE = 56;
const MIDDLE = SIZE / 2;
/** Everything below is in tiles from the middle. */
const OPEN_WITHIN = 7;
const ROAD = { down: 3, width: 2, sway: 2.4 };
const POND = { x: -6, y: 8, radius: 2.8 };
const GARAGE: Area = { x: MIDDLE + 2, y: MIDDLE - 10, width: 8, height: 7 };
/** In the garage's front wall, so the torch can shine in on the car. */
const DOORWAY: Area = { x: GARAGE.x + 2, y: GARAGE.y + GARAGE.height - 1, width: 4, height: 1 };
const CAR: Area = { x: GARAGE.x + 3, y: GARAGE.y + 2, width: 2, height: 3 };

/** A city has no woods for there to be a clearing in. */
const WOODED = BIOME_IDS.filter((id) => SCENERY[id].hasWoods);

/** Where the survivor stands. */
export const CLEARING_MIDDLE: Point = {
  x: MIDDLE * tuning.world.tileSize,
  y: MIDDLE * tuning.world.tileSize,
};

/** A clearing in the woods, to show behind the menu. The maps people play on come from the server. */
export function growClearing(seed: number): GameMap {
  const tiles = Uint8Array.from({ length: SIZE * SIZE }, (_, index) =>
    tileFor(index % SIZE, Math.floor(index / SIZE), seed),
  );
  return {
    size: SIZE,
    tiles,
    artSeed: seed,
    biome: pickFrom(WOODED, createRandom(seed)()),
    buildings: [{ ...GARAGE, kind: BuildingKind.Garage }],
    doors: [],
    furniture: [{ ...CAR, kind: FurnitureKind.Car, facing: Facing.Down }],
  };
}

function tileFor(x: number, y: number, seed: number): Tile {
  if (contains(CAR, x, y)) return Tile.Furniture;
  if (contains(DOORWAY, x, y)) return Tile.Floor;
  if (contains(GARAGE, x, y)) return isOnEdge(GARAGE, x, y) ? Tile.Wall : Tile.Floor;

  const [across, down] = [x + 0.5 - MIDDLE, y + 0.5 - MIDDLE];
  const roadTop = ROAD.down + (smoothNoise(x / 7, 0, seed) - 0.5) * ROAD.sway;
  if (down >= roadTop && down < roadTop + ROAD.width) return Tile.Road;
  if (Math.hypot(across - POND.x, down - POND.y) < POND.radius) return Tile.Water;

  const intoWoods = Math.hypot(across, down) - OPEN_WITHIN;
  const thickness = smoothNoise(x / 2.5, y / 2.5, seed);
  return intoWoods > 0 && thickness > 0.62 - intoWoods * 0.03 ? Tile.Tree : Tile.Grass;
}

function isOnEdge({ x: left, y: top, width, height }: Area, x: number, y: number): boolean {
  return x === left || y === top || x === left + width - 1 || y === top + height - 1;
}
