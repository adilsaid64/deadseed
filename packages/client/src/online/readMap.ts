import { BIOME_IDS, type GameMap, unpackTiles } from "@deadseed/shared";
import type { MapState } from "@deadseed/shared/messages";

/** Unpacks the map the server sent. */
export function readMap({ size, artSeed, biome, tiles, buildings, furniture }: MapState): GameMap {
  const id = BIOME_IDS[biome];
  if (!id || tiles.length !== size * size) throw new Error("The server sent a broken map");
  return {
    size,
    artSeed,
    biome: id,
    tiles: unpackTiles(tiles),
    buildings: [...buildings],
    furniture: [...furniture],
  };
}
