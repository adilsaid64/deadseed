import {
  type Point,
  pickFrom,
  type Random,
  Tile,
  type TileGrid,
  tileAt,
  tuning,
} from "@deadseed/shared";
import { blocksWalking, distancesFrom } from "./distances.ts";
import { tilesIn } from "./grid.ts";

/** Far enough apart that squadmates don't start on top of each other. */
const RING_RADIUS = 60;
/** Tiles that must be open on every side of a squad's start, so its whole ring fits. */
const OPEN_AROUND = 2;
/** Less than the gap between two places in a ring. */
const ROOM_FOR_ONE = 30;

/** The middle of the map, which is always clear. */
export function townSquare({ size }: TileGrid): Point {
  const middle = (size / 2) * tuning.world.tileSize;
  return { x: middle, y: middle };
}

interface Surroundings {
  readonly people: readonly Point[];
  readonly dangers: readonly Point[];
}

/** Where each squad starts and comes back to. */
export class SquadStarts {
  readonly #middles: readonly Point[];

  /** The random numbers must be secret, or someone could work out where everyone starts. */
  constructor(map: TileGrid, random: Random) {
    this.#middles = farApart(openGround(map), tuning.match.squads, random);
  }

  /** A place with the rest of the squad, as safe as it can be. */
  placeFor(squad: number, surroundings: Surroundings): Point {
    const middle = this.#middles[squad];
    if (!middle) throw new Error(`Squad ${squad} has nowhere to start`);
    return safestOf(ringAround(middle), surroundings);
  }
}

/** Places for a squad to stand, in a ring. */
export function ringAround({ x, y }: Point, places: number = tuning.match.squadSize): Point[] {
  return Array.from({ length: places }, (_, place) => {
    const angle = (place / places) * Math.PI * 2;
    return { x: x + Math.cos(angle) * RING_RADIUS, y: y + Math.sin(angle) * RING_RADIUS };
  });
}

/** The place furthest from anything dangerous, and not on top of anyone if that can be helped. */
export function safestOf(places: readonly Point[], { people, dangers }: Surroundings): Point {
  const free = places.filter((place) => distanceToNearest(place, people) > ROOM_FOR_ONE);
  const safest = furthestFrom(dangers, free.length > 0 ? free : places);
  if (!safest) throw new Error("There are no places to choose from");
  return safest;
}

/** Picks one at random, then keeps adding whichever is furthest from the rest. */
function farApart(open: readonly Point[], count: number, random: Random): Point[] {
  const chosen = [pickFrom(open, random())];
  while (chosen.length < count) {
    const next = furthestFrom(chosen, open);
    if (next) chosen.push(next);
  }
  return chosen;
}

/** The middle of every tile with open ground all round it, that can be walked to from town. */
function openGround(map: TileGrid): Point[] {
  const { size } = map;
  const { tileSize } = tuning.world;
  const middle = size / 2;
  const steps = distancesFrom(map, [middle * size + middle], blocksWalking);
  const side = OPEN_AROUND * 2 + 1;
  const open: Point[] = [];
  steps.forEach((distance, index) => {
    if (distance === -1) return;
    const [x, y] = [index % size, Math.floor(index / size)];
    const around = { x: x - OPEN_AROUND, y: y - OPEN_AROUND, width: side, height: side };
    if ([...tilesIn(around)].every(([column, row]) => isOutdoors(tileAt(map, column, row)))) {
      open.push({ x: (x + 0.5) * tileSize, y: (y + 0.5) * tileSize });
    }
  });
  return open;
}

function isOutdoors(tile: Tile): boolean {
  return tile === Tile.Grass || tile === Tile.Road;
}

/** The first of the best, if several are as good. */
function furthestFrom(others: readonly Point[], places: readonly Point[]): Point | undefined {
  let best: Point | undefined;
  let furthest = -1;
  for (const place of places) {
    const distance = distanceToNearest(place, others);
    if (distance <= furthest) continue;
    furthest = distance;
    best = place;
  }
  return best;
}

function distanceToNearest({ x, y }: Point, others: readonly Point[]): number {
  return Math.min(...others.map((other) => Math.hypot(other.x - x, other.y - y)));
}
