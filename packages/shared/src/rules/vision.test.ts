import { expect, test } from "vitest";
import { player, vision } from "../tuning.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import { canSee, sightDistance } from "./vision.ts";

const viewer = { x: 820, y: 820, aim: 0 };

function field(...blocks: [x: number, y: number, tile: Tile][]): TileGrid {
  const map = { size: 40, tiles: new Uint8Array(40 * 40) };
  for (const [x, y, tile] of blocks) map.tiles[y * 40 + x] = tile;
  return map;
}

function pointAt(angle: number, distance: number): { x: number; y: number } {
  return { x: viewer.x + Math.cos(angle) * distance, y: viewer.y + Math.sin(angle) * distance };
}

test("sees ahead, but not behind", () => {
  expect(canSee(viewer, pointAt(0, 300), field())).toBe(true);
  expect(canSee(viewer, pointAt(Math.PI, 300), field())).toBe(false);
});

test("the cone ends at its edge and at its range", () => {
  const degrees = Math.PI / 180;
  expect(canSee(viewer, pointAt(vision.halfAngle, 300), field())).toBe(true);
  expect(canSee(viewer, pointAt(vision.halfAngle + 5 * degrees, 300), field())).toBe(false);
  expect(canSee(viewer, pointAt(0, vision.range), field())).toBe(true);
  expect(canSee(viewer, pointAt(0, vision.range + player.visibleRadius + 1), field())).toBe(false);
});

test("notices someone close behind", () => {
  expect(canSee(viewer, pointAt(Math.PI, vision.nearbyRange), field())).toBe(true);
});

test("walls and trees hide people, even up close, but water doesn't", () => {
  const behindBlock = { x: 900, y: 820 };
  expect(canSee(viewer, behindBlock, field([21, 20, Tile.Wall]))).toBe(false);
  expect(canSee(viewer, behindBlock, field([21, 20, Tile.Tree]))).toBe(false);
  expect(canSee(viewer, behindBlock, field([21, 20, Tile.Water]))).toBe(true);
});

test("a look never slips between two walls that touch at a corner", () => {
  const map = field([21, 20, Tile.Wall], [20, 21, Tile.Wall]);
  const diagonal = Math.SQRT1_2;
  expect(sightDistance(map, viewer, diagonal, diagonal, 400)).toBeLessThan(40);
});
