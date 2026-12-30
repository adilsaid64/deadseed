import { blocksMoving, Tile, type TileGrid } from "@deadseed/shared";

/** Maps are made so that you never have to swim. Doors don't count, as someone can open them. */
export function blocksWalking(tile: Tile): boolean {
  return blocksForGood(tile) || tile === Tile.Water;
}

/** Whether nobody could ever get through, by opening it or by breaking it down. */
export function blocksForGood(tile: Tile): boolean {
  return blocksMoving(tile) && tile !== Tile.Door;
}

/**
 * Steps from the nearest starting tile to every tile that can be reached. -1 means it can't be.
 * Starting tiles are given by their place in the grid.
 */
export function distancesFrom(
  { size, tiles }: TileGrid,
  starts: Iterable<number>,
  isBlocking: (tile: Tile) => boolean,
): Int32Array {
  const distances = new Int32Array(size * size).fill(-1);
  const queue = [...starts];
  for (const start of queue) distances[start] = 0;
  spread(size, queue, (index, from) => {
    if (distances[index] !== -1 || isBlocking(tiles[index] as Tile)) return false;
    distances[index] = (distances[from] ?? 0) + 1;
    return true;
  });
  return distances;
}

/** Whether you can get from any of these places to any other, without leaving them. */
export function isAllConnected({ size }: TileGrid, places: ReadonlySet<number>): boolean {
  const unreached = new Set(places);
  const [start] = unreached;
  if (start === undefined) return false;
  unreached.delete(start);
  spread(size, [start], (index) => unreached.delete(index));
  return unreached.size === 0;
}

/** Moves out from each place in the queue to those next to it, and adds any that can be entered. */
function spread(
  size: number,
  queue: number[],
  enter: (index: number, from: number) => boolean,
): void {
  for (const current of queue) {
    const x = current % size;
    const visit = (index: number): void => {
      if (enter(index, current)) queue.push(index);
    };
    if (x + 1 < size) visit(current + 1);
    if (x > 0) visit(current - 1);
    if (current + size < size * size) visit(current + size);
    if (current >= size) visit(current - size);
  }
}
