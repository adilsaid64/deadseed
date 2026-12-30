import {
  type Building,
  type GameMap,
  isInBuilding,
  isLandmark,
  type Point,
  pickFrom,
  type Random,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import { tilesIn } from "./grid.ts";

const { tileSize } = tuning.world;

/** Less than the gap between two tiles. */
const ROOM_FOR_ONE = 30;

export interface Base {
  /** Its place in the map's list of buildings. */
  readonly index: number;
  readonly building: Building;
  /** Everywhere there is room to stand, starting with where the squad gathers. */
  readonly places: readonly Point[];
}

interface Surroundings {
  readonly people: readonly Point[];
  readonly dangers: readonly Point[];
}

/** Which base each squad has, for the whole match. */
export class Bases {
  readonly #bases: readonly Base[];

  /** The random numbers must be secret, or someone could work out whose base is where. */
  constructor(map: GameMap, random: Random) {
    const landmarks = [...map.buildings.entries()].filter(([, { kind }]) => isLandmark(kind));
    this.#bases = landmarks
      .map(([index, building]) => ({ index, building, places: placesIn(map, building, random) }))
      .map((base) => ({ base, order: random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ base }) => base);
  }

  of(squad: number): Base {
    const base = this.#bases[squad];
    if (!base) throw new Error(`Squad ${squad} has no base`);
    return base;
  }
}

/**
 * Where to start in a base, or come back to. That is with the rest of the squad, unless something
 * dangerous has got in.
 */
export function placeIn(
  map: GameMap,
  { building, places }: Base,
  { people, dangers }: Surroundings,
): Point {
  const free = places.filter((place) => distanceToNearest(place, people) > ROOM_FOR_ONE);
  const inside = dangers.filter((danger) => isInBuilding(map, building, danger));
  const place = furthestFrom(inside, free.length > 0 ? free : places);
  if (!place) throw new Error("There is nowhere to stand in this base");
  return place;
}

/** The middle of every bare bit of floor. The first has as much room round it as there is. */
function placesIn(map: GameMap, building: Building, random: Random): Point[] {
  const floor = [...tilesIn(building)].filter(([x, y]) => tileAt(map, x, y) === Tile.Floor);
  const roomAround = ([x, y]: readonly [number, number]): number =>
    [...tilesIn({ x: x - 1, y: y - 1, width: 3, height: 3 })].filter(
      ([nearX, nearY]) => tileAt(map, nearX, nearY) === Tile.Floor,
    ).length;
  const most = Math.max(...floor.map(roomAround));
  const [middleX, middleY] = pickFrom(
    floor.filter((tile) => roomAround(tile) === most),
    random(),
  );
  return floor
    .map(([x, y]) => ({
      place: { x: (x + 0.5) * tileSize, y: (y + 0.5) * tileSize },
      away: Math.hypot(x - middleX, y - middleY),
    }))
    .sort((a, b) => a.away - b.away)
    .map(({ place }) => place);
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
