import type { Point } from "../geometry.ts";
import { type player, world } from "../tuning.ts";
import { Tile, type TileGrid, tileAt } from "../world/tiles.ts";

/** How someone is getting about. What each one allows is in the tuning. */
export type Stance = keyof typeof player.stances;
export type StanceRules = (typeof player.stances)[Stance];

/**
 * Decided only by where someone is, so the server and every browser always agree without being told.
 * You walk through the shallows, and swim once it is deep.
 */
export function stanceAt(map: TileGrid, point: Point): Stance {
  return isDeep(map, point) ? "swimming" : "walking";
}

/**
 * Water is deep inside any two by two block of it, away from the block's edges. So a stream one tile
 * wide is never deep, and can be waded or dashed across.
 */
function isDeep(map: TileGrid, { x, y }: Point): boolean {
  return blocksAround(x).some((left) =>
    blocksAround(y).some((top) => isWaterBlock(map, left, top)),
  );
}

/** Where the blocks start, along one direction, that hold a position clear of their edges. */
function blocksAround(position: number): [number, number] {
  const { shoreWidth, tileSize } = world;
  return [
    Math.floor((position - shoreWidth) / tileSize),
    Math.floor((position + shoreWidth) / tileSize) - 1,
  ];
}

function isWaterBlock(map: TileGrid, left: number, top: number): boolean {
  return (
    tileAt(map, left, top) === Tile.Water &&
    tileAt(map, left + 1, top) === Tile.Water &&
    tileAt(map, left, top + 1) === Tile.Water &&
    tileAt(map, left + 1, top + 1) === Tile.Water
  );
}
