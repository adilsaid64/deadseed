import type { Area, Tile, TileGrid } from "@deadseed/shared";

/** Changing a map while it is being made. Nothing here checks for the edge of the map. */

export function getTile(grid: TileGrid, x: number, y: number): Tile {
  return grid.tiles[y * grid.size + x] as Tile;
}

export function setTile(grid: TileGrid, x: number, y: number, tile: Tile): void {
  grid.tiles[y * grid.size + x] = tile;
}

export function fill(grid: TileGrid, area: Area, tile: Tile): void {
  for (const [x, y] of tilesIn(area)) setTile(grid, x, y, tile);
}

export function* tilesIn({ x, y, width, height }: Area): Generator<[x: number, y: number]> {
  for (let row = y; row < y + height; row++) {
    for (let column = x; column < x + width; column++) yield [column, row];
  }
}

/** The same area with this many more tiles on every side. Fewer, if negative. */
export function grown({ x, y, width, height }: Area, by: number): Area {
  return { x: x - by, y: y - by, width: width + by * 2, height: height + by * 2 };
}

export function contains(area: Area, x: number, y: number): boolean {
  return x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height;
}
