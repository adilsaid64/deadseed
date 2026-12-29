import { Tile, type TileGrid } from "./tiles.ts";

export const BIOME_IDS = ["town", "frozen", "dust", "marsh"] as const;
export type BiomeId = (typeof BIOME_IDS)[number];

/** A finished map. Only the server knows how to make one, so that code never reaches a browser. */
export interface GameMap extends TileGrid {
  /** For drawing details that every player should see the same. It says nothing about the layout. */
  readonly artSeed: number;
  readonly biome: BiomeId;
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
