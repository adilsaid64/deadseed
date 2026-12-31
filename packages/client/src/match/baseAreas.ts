import {
  type Building,
  type GameMap,
  isInBuilding,
  middleOfArea,
  type Point,
} from "@deadseed/shared";

/** Something about a base, which says which of the map's buildings it is. */
interface OfBase {
  readonly building: number;
}

export function middleOfBase(map: GameMap, building: number): Point {
  return middleOfArea(areaOf(map, building));
}

/** The base that someone is inside, if they are in one. */
export function baseAround<Base extends OfBase>(
  map: GameMap,
  bases: Iterable<Base>,
  someone: Point,
): Base | undefined {
  for (const base of bases) {
    if (isInBuilding(map, areaOf(map, base.building), someone)) return base;
  }
  return undefined;
}

function areaOf(map: GameMap, index: number): Building {
  const building = map.buildings[index];
  if (!building) throw new Error("The map has no such building");
  return building;
}
