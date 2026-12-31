import type { Doorway } from "../world/map.ts";

/** In place of a squad's number, where there isn't one. */
export const NOBODY = -1;

/** In place of a squad's number, for the zombies. A base that nobody holds is really theirs. */
export const HORDE = -2;

/** Who has a base, as in the match's state. */
interface Held {
  /** Its place in the map's list of buildings. */
  readonly building: number;
  /** A squad, or `NOBODY`. */
  readonly holder: number;
}

/** The buildings that a squad has now, or those that nobody does. */
export function buildingsOf(squad: number, bases: Iterable<Held>): Set<number> {
  const own = new Set<number>();
  for (const { building, holder } of bases) if (holder === squad) own.add(building);
  return own;
}

/** The buildings whose doors open for a squad: its own, and any that nobody has locked. */
export function buildingsOpenTo(squad: number, bases: Iterable<Held>): Set<number> {
  const open = new Set<number>();
  for (const { building, holder } of bases) {
    if (holder === squad || holder === NOBODY) open.add(building);
  }
  return open;
}

export function doorwaysOf(buildings: ReadonlySet<number>, doors: readonly Doorway[]): Doorway[] {
  return doors.filter(({ building }) => buildings.has(building));
}
