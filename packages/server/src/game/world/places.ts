import { type Point, type TileGrid, tuning } from "@deadseed/shared";

const { tileSize } = tuning.world;

export function distanceToNearest({ x, y }: Point, others: readonly Point[]): number {
  return Math.min(...others.map((other) => Math.hypot(other.x - x, other.y - y)));
}

/** The first of the best, if several are as good. */
export function furthestFrom(others: readonly Point[], places: readonly Point[]): Point {
  let [best] = places;
  if (!best) throw new Error("There are no places to choose from");
  let furthest = distanceToNearest(best, others);
  for (const place of places) {
    const distance = distanceToNearest(place, others);
    if (distance <= furthest) continue;
    furthest = distance;
    best = place;
  }
  return best;
}

/** The middle of the map, which is always clear. */
export function townSquare({ size }: TileGrid): Point {
  const middle = (size / 2) * tileSize;
  return { x: middle, y: middle };
}
