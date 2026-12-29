import { expect, test } from "vitest";
import { Tile, type TileGrid } from "../world/tiles.ts";
import { type Stance, stanceAt } from "./stance.ts";

/** Water from x = 480, for this many tiles. */
function river(width: number): TileGrid {
  const map = { size: 40, tiles: new Uint8Array(40 * 40) };
  for (let y = 0; y < map.size; y++) {
    for (let x = 12; x < 12 + width; x++) map.tiles[y * map.size + x] = Tile.Water;
  }
  return map;
}

/** The stance at every pixel from one bank to the other. */
function across(map: TileGrid, y: number): Stance[] {
  return Array.from({ length: 300 }, (_, step) => stanceAt(map, { x: 440 + step, y }));
}

test("walks through the shallows, and swims once it is deep", () => {
  const map = river(4);
  expect(stanceAt(map, { x: 470, y: 400 })).toBe("walking");
  expect(stanceAt(map, { x: 490, y: 400 })).toBe("walking");
  expect(stanceAt(map, { x: 500, y: 400 })).toBe("swimming");
});

test("a stream one tile wide is never deep", () => {
  expect(across(river(1), 410)).not.toContain("swimming");
});

test("crossing wider water starts and stops swimming once, with no flicker", () => {
  for (const width of [2, 3, 4]) {
    for (let y = 400; y < 440; y++) {
      const stances = across(river(width), y);
      const changes = stances.filter((stance, step) => step > 0 && stance !== stances[step - 1]);
      expect(changes).toEqual(["swimming", "walking"]);
    }
  }
});
