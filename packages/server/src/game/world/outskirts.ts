import { type GameMap, isBuilt, middleOfTile, type Point, tileAt } from "@deadseed/shared";
import { blocksWalking, distancesFrom } from "./distances.ts";

/** In tiles. */
const CLOSE_TO_EDGE = 7;

/** Open ground close to the edge of the map, from where you can walk to everywhere else. */
export function findOutskirts(map: GameMap): Point[] {
  const { size } = map;
  const middle = ((size + 1) * size) / 2;
  const open: { place: Point; toEdge: number }[] = [];
  distancesFrom(map, [middle], blocksWalking).forEach((distance, index) => {
    const [x, y] = [index % size, Math.floor(index / size)];
    if (distance < 0 || isBuilt(tileAt(map, x, y))) return;
    open.push({ place: middleOfTile(x, y), toEdge: Math.min(x, y, size - 1 - x, size - 1 - y) });
  });
  // Some maps have lakes and woods all the way round.
  const closest = Math.min(...open.map(({ toEdge }) => toEdge));
  return open
    .filter(({ toEdge }) => toEdge <= Math.max(closest, CLOSE_TO_EDGE))
    .map(({ place }) => place);
}
