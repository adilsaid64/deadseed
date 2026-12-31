import type { Point } from "../geometry.ts";
import type { BuildingKind, Facing, FurnitureKind } from "../kinds.ts";
import { world } from "../tuning.ts";
import { isBuilt, Tile, type TileGrid, tileAt } from "./tiles.ts";

export const BIOME_IDS = ["town", "frozen", "dust", "marsh", "city"] as const;
export type BiomeId = (typeof BIOME_IDS)[number];

/** An area of the map, measured in tiles. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function contains(area: Area, tileX: number, tileY: number): boolean {
  return (
    tileX >= area.x &&
    tileY >= area.y &&
    tileX < area.x + area.width &&
    tileY < area.y + area.height
  );
}

/** Areas are measured in tiles, and people in pixels. */
export function middleOfArea({ x, y, width, height }: Area): Point {
  return { x: (x + width / 2) * world.tileSize, y: (y + height / 2) * world.tileSize };
}

export function middleOfTile(x: number, y: number): Point {
  return middleOfArea({ x, y, width: 1, height: 1 });
}

/** It may not fill its area: some are missing a corner. See `isInBuilding`. */
export interface Building extends Area {
  readonly kind: BuildingKind;
}

/** Whether a point is really in a building, and not in a corner that it is missing. */
export function isInBuilding(grid: TileGrid, building: Building, { x, y }: Point): boolean {
  const [tileX, tileY] = [Math.floor(x / world.tileSize), Math.floor(y / world.tileSize)];
  return contains(building, tileX, tileY) && isBuilt(tileAt(grid, tileX, tileY));
}

/** Where a door is, in the outer wall of a base. */
export interface Doorway extends Area {
  /** Its building's place in the map's list. */
  readonly building: number;
}

/** Its area is how it lies on the map, after turning. */
export interface Furniture extends Area {
  readonly kind: FurnitureKind;
  readonly facing: Facing;
}

/** A finished map. Only the server knows how to make one, so that code never reaches a browser. */
export interface GameMap extends TileGrid {
  /** For drawing details that every player should see the same. It says nothing about the layout. */
  readonly artSeed: number;
  readonly biome: BiomeId;
  readonly buildings: readonly Building[];
  /** All closed to begin with. */
  readonly doors: readonly Doorway[];
  readonly furniture: readonly Furniture[];
}

const KINDS_OF_TILE = Object.keys(Tile).length;

/** One digit for each tile. */
export function packTiles(tiles: Uint8Array): string {
  return tiles.join("");
}

export function unpackTiles(text: string): Uint8Array {
  return Uint8Array.from(text, (digit) => {
    const tile = Number(digit);
    if (!(tile < KINDS_OF_TILE)) throw new Error(`There is no tile ${digit}`);
    return tile;
  });
}
