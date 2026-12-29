import { type Tile, type TileGrid, tuning } from "@deadseed/shared";

const { tileSize } = tuning.world;

interface PlacedTile {
  readonly tile: Tile;
  readonly x: number;
  readonly y: number;
  /** Where its top left corner is, in world pixels. */
  readonly left: number;
  readonly top: number;
}

/** Goes along each row in turn, from the top. */
export function forEachTile(map: TileGrid, visit: (place: PlacedTile) => void): void {
  map.tiles.forEach((tile, index) => {
    const x = index % map.size;
    const y = Math.floor(index / map.size);
    visit({ tile: tile as Tile, x, y, left: x * tileSize, top: y * tileSize });
  });
}
