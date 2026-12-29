import { world } from "../tuning.ts";
import type { TileGrid } from "../world/tiles.ts";
import type { Point } from "./vision.ts";

/** Players start in a ring around the town square, which every map keeps clear. */
export function spawnPoint(map: TileGrid, playerNumber: number): Point {
  const middle = (map.size / 2) * world.tileSize;
  const angle = playerNumber * ((Math.PI * 2) / 12) * 5;
  return { x: middle + Math.cos(angle) * 90, y: middle + Math.sin(angle) * 90 };
}
