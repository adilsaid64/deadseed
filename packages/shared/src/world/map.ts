import type { BuildingKind, Facing, FurnitureKind } from "../kinds.ts";
import { Tile, type TileGrid } from "./tiles.ts";

export const BIOME_IDS = ["town", "frozen", "dust", "marsh"] as const;
export type BiomeId = (typeof BIOME_IDS)[number];

/** An area of the map, measured in tiles. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Its walls are the outermost tiles of its area. */
export interface Building extends Area {
  readonly kind: BuildingKind;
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
