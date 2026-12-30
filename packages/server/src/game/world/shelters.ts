import {
  type Building,
  type GameMap,
  isInBuilding,
  isLandmark,
  middleOfTile,
  type Point,
  pickFrom,
  type Random,
  Tile,
  tileAt,
} from "@deadseed/shared";
import { tilesIn } from "./grid.ts";
import { distanceToNearest, furthestFrom } from "./places.ts";

/** Less than the gap between two tiles. */
const ROOM_FOR_ONE = 30;

/** A landmark, as somewhere for a squad to live. */
export interface Shelter {
  /** Its place in the map's list of buildings. */
  readonly index: number;
  readonly building: Building;
  /** Everywhere there is room to stand, starting with where a squad gathers. */
  readonly places: readonly Point[];
}

export interface Surroundings {
  readonly people: readonly Point[];
  readonly dangers: readonly Point[];
}

/** All of them, in a random order. */
export function findShelters(map: GameMap, random: Random): Shelter[] {
  return [...map.buildings.entries()]
    .filter(([, { kind }]) => isLandmark(kind))
    .map(([index, building]) => ({ index, building, places: placesIn(map, building, random) }))
    .map((shelter) => ({ shelter, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ shelter }) => shelter);
}

/**
 * Where to start in a shelter, or come back to. That is with the rest of the squad, unless something
 * dangerous has got in.
 */
export function placeIn(
  map: GameMap,
  { building, places }: Shelter,
  { people, dangers }: Surroundings,
): Point {
  const free = places.filter((place) => distanceToNearest(place, people) > ROOM_FOR_ONE);
  const inside = dangers.filter((danger) => isInBuilding(map, building, danger));
  return furthestFrom(inside, free.length > 0 ? free : places);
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
      place: middleOfTile(x, y),
      away: Math.hypot(x - middleX, y - middleY),
    }))
    .sort((a, b) => a.away - b.away)
    .map(({ place }) => place);
}
