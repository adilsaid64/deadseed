import { type Area, middleOfArea, type Point, type TileGrid } from "@deadseed/shared";

/** In tiles, along each side. */
const SQUARE_WIDTH = 8;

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

/** The square in the middle of every map. Layouts must keep it clear. */
export function townSquareArea({ size }: TileGrid): Area {
  const start = (size - SQUARE_WIDTH) / 2;
  return { x: start, y: start, width: SQUARE_WIDTH, height: SQUARE_WIDTH };
}

/** The middle of the map, which is always clear. */
export function townSquare(grid: TileGrid): Point {
  return middleOfArea(townSquareArea(grid));
}
