import { type GameMap, type Point, pickFrom, type Random, Tile, tuning } from "@deadseed/shared";
import { between } from "../random.ts";
import { finds, stocks } from "../tuning.ts";
import { getTile, tilesIn } from "../world/grid.ts";
import type { Stack } from "./Stack.ts";

/** Somewhere that something can be found. */
export interface Find extends Point {
  readonly stack: Stack;
}

/** Decides what is lying around in every building, each thing on its own bare bit of floor. */
export function stockBuildings(map: GameMap, random: Random): Find[] {
  return map.buildings.flatMap((building) => {
    const { mustHave, mayHave, extra } = stocks[building.kind];
    const more = Array.from({ length: between(extra, random) }, () => pickFrom(mayHave, random()));
    const floor = [...tilesIn(building)].filter(([x, y]) => getTile(map, x, y) === Tile.Floor);
    return [...mustHave, ...more].flatMap((item) => {
      const [tile] = floor.splice(Math.floor(random() * floor.length), 1);
      if (!tile) return [];
      const [x, y] = tile;
      return { ...middleOf(x, y), stack: { item, count: finds[item].count } };
    });
  });
}

function middleOf(x: number, y: number): Point {
  const { tileSize } = tuning.world;
  return { x: (x + 0.5) * tileSize, y: (y + 0.5) * tileSize };
}
