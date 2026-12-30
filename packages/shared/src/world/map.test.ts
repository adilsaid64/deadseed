import { expect, test } from "vitest";
import { BuildingKind } from "../kinds.ts";
import { openField } from "../rules/testing.ts";
import { world } from "../tuning.ts";
import { isInBuilding } from "./map.ts";
import { Tile } from "./tiles.ts";

test("a missing corner isn't part of a building, but its doors and furniture are", () => {
  const map = openField();
  const building = { kind: BuildingKind.Garage, x: 10, y: 10, width: 3, height: 1 };
  const isIn = (tileX: number): boolean =>
    isInBuilding(map, building, { x: (tileX + 0.5) * world.tileSize, y: 10.5 * world.tileSize });
  for (const [x, tile] of [
    [9, Tile.Wall],
    [10, Tile.Door],
    [11, Tile.Furniture],
    [12, Tile.Road],
  ] as const) {
    map.tiles[10 * map.size + x] = tile;
  }
  expect([9, 10, 11, 12].map(isIn)).toEqual([false, true, true, false]);
});
