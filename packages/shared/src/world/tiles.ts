import { world } from "../tuning.ts";

export const Tile = { Grass: 0, Road: 1, Water: 2, Tree: 3, Wall: 4, Floor: 5 } as const;
export type Tile = (typeof Tile)[keyof typeof Tile];

export interface TileGrid {
  /** Tiles along each side. */
  readonly size: number;
  readonly tiles: Uint8Array;
}

/** Anything off the map counts as a wall. */
export function tileAt(grid: TileGrid, tileX: number, tileY: number): Tile {
  if (tileX < 0 || tileY < 0 || tileX >= grid.size || tileY >= grid.size) return Tile.Wall;
  return grid.tiles[tileY * grid.size + tileX] as Tile;
}

export function tileAtPoint(grid: TileGrid, x: number, y: number): Tile {
  return tileAt(grid, Math.floor(x / world.tileSize), Math.floor(y / world.tileSize));
}

export function blocksWalking(tile: Tile): boolean {
  return tile === Tile.Water || tile === Tile.Tree || tile === Tile.Wall;
}

/** You can see across water, but not through trees or walls. */
export function blocksSight(tile: Tile): boolean {
  return tile === Tile.Tree || tile === Tile.Wall;
}

/** Steps from a starting tile to every tile that can be walked to. -1 means it can't be reached. */
export function walkingDistances(grid: TileGrid, startX: number, startY: number): Int32Array {
  const { size, tiles } = grid;
  const distances = new Int32Array(size * size).fill(-1);
  const start = startY * size + startX;
  const queue = [start];
  distances[start] = 0;
  for (const current of queue) {
    const x = current % size;
    const next = (distances[current] ?? 0) + 1;
    const visit = (index: number): void => {
      if (distances[index] !== -1 || blocksWalking(tiles[index] as Tile)) return;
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
