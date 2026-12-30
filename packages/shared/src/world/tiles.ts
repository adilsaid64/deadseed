import { world } from "../tuning.ts";

export const Tile = {
  Grass: 0,
  Road: 1,
  Water: 2,
  Tree: 3,
  Wall: 4,
  Floor: 5,
  Furniture: 6,
} as const;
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

/** Water doesn't, because you can swim. */
export function blocksMoving(tile: Tile): boolean {
  return tile === Tile.Tree || tile === Tile.Wall || tile === Tile.Furniture;
}

/** You can see across water and over furniture, but not through trees or walls. */
export function blocksSight(tile: Tile): boolean {
  return tile === Tile.Tree || tile === Tile.Wall;
}
