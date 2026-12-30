import { blocksMoving, Tile, type TileGrid } from "@deadseed/shared";

/** Maps are made so that you never have to swim. */
export function blocksWalking(tile: Tile): boolean {
  return blocksMoving(tile) || tile === Tile.Water;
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
  for (const current of queue) {
    const x = current % size;
    const next = (distances[current] ?? 0) + 1;
    const visit = (index: number): void => {
      if (distances[index] !== -1 || isBlocking(tiles[index] as Tile)) return;
      distances[index] = next;
      queue.push(index);
    };
    if (x + 1 < size) visit(current + 1);
    if (x > 0) visit(current - 1);
    if (current + size < tiles.length) visit(current + size);
    if (current >= size) visit(current - size);
  }
  return distances;
}
