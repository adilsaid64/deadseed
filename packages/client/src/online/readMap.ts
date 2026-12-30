import { BIOME_IDS, type GameMap, unpackTiles } from "@deadseed/shared";
import type { MapState } from "@deadseed/shared/messages";

/** Unpacks the map the server sent. */
export function readMap(state: MapState): GameMap {
  const { size, artSeed, biome, tiles, buildings, doors, furniture } = state;
  const id = BIOME_IDS[biome];
  if (!id || tiles.length !== size * size) throw new Error("The server sent a broken map");
  return {
    size,
    artSeed,
    biome: id,
    tiles: unpackTiles(tiles),
    buildings: [...buildings],
    doors: [...doors],
    furniture: [...furniture],
  };
}
