import {
  BuildingKind,
  type GameMap,
  HORDE,
  isLandmark,
  type Landmark,
  NOBODY,
} from "@deadseed/shared";

const LANDMARK_NAMES: Readonly<Record<Landmark, string>> = {
  [BuildingKind.Hospital]: "hospital",
  [BuildingKind.Armoury]: "armoury",
  [BuildingKind.Garage]: "garage",
  [BuildingKind.RadioTower]: "radio tower",
};

/** What to call a base. Every map has one of each kind. */
export function baseName(map: GameMap, building: number): string {
  const kind = map.buildings[building]?.kind;
  if (kind === undefined || !isLandmark(kind)) throw new Error("That building isn't a base");
  return LANDMARK_NAMES[kind];
}

/** People count from one. */
export function squadName(squad: number): string {
  return `Squad ${squad + 1}`;
}

/** Whoever holds a base, or is taking one. */
export function sideName(side: number): string {
  return side === NOBODY || side === HORDE ? "The horde" : squadName(side);
}

export function counted(count: number, thing: string): string {
  return `${count} ${thing}${count === 1 ? "" : "s"}`;
}
