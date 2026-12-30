import type { Point } from "../geometry.ts";
import { door, player, world } from "../tuning.ts";
import type { Area, Doorway } from "../world/map.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import type { PlayerBody } from "./player.ts";

/** How strong a door is, from 100 for a sound one to 0 for one that is broken for good. */
interface Strength {
  readonly health: number;
}

/** What each door is called in a match's state. They are in the same order as the map's. */
export function doorId(index: number): string {
  return String(index);
}

/** The only way the map ever changes: a shut door is a tile of its own, and an open one is floor. */
export function setDoor({ size, tiles }: TileGrid, doorway: Area, isOpen: boolean): void {
  const { x, y, width, height } = doorway;
  for (let row = y; row < y + height; row++) {
    tiles.fill(isOpen ? Tile.Floor : Tile.Door, row * size + x, row * size + x + width);
  }
}

/** How far a point is from the edge of an area, along whichever side is further. 0 is inside. */
export function distanceToArea({ x, y }: Point, area: Area): number {
  const { tileSize } = world;
  const [left, top] = [area.x * tileSize, area.y * tileSize];
  const [right, bottom] = [left + area.width * tileSize, top + area.height * tileSize];
  return Math.max(left - x, x - right, top - y, y - bottom, 0);
}

/**
 * Which door someone would repair now: the nearest one of their squad's that is damaged, but not
 * broken. The server uses this to decide, and browsers to show it.
 */
export function nextRepair(
  person: Point & Pick<PlayerBody, "condition">,
  own: ReadonlySet<number>,
  doors: readonly Doorway[],
  strengths: { get(id: string): Strength | undefined },
): number | undefined {
  if (!player.conditions[person.condition].canAct) return undefined;
  let next: number | undefined;
  let closest: number = door.repairsWithin;
  doors.forEach((doorway, index) => {
    const { health } = strengths.get(doorId(index)) ?? { health: 100 };
    const distance = distanceToArea(person, doorway);
    const needsIt = health > 0 && health < 100;
    if (!needsIt || distance >= closest || !own.has(doorway.building)) return;
    closest = distance;
    next = index;
  });
  return next;
}
