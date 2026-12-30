import { expect, test } from "vitest";
import { player } from "../tuning.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import { canSee, sightDistance } from "./vision.ts";

const torch = player.stances.walking.sight;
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
  expect(canSee(viewer, pointAt(torch.halfAngle, 300), field())).toBe(true);
  expect(canSee(viewer, pointAt(torch.halfAngle + 5 * degrees, 300), field())).toBe(false);
  expect(canSee(viewer, pointAt(0, torch.range), field())).toBe(true);
  expect(canSee(viewer, pointAt(0, torch.range + player.visibleRadius + 1), field())).toBe(false);
});

test("notices someone close behind", () => {
  expect(canSee(viewer, pointAt(Math.PI, player.noticesWithin), field())).toBe(true);
});

test("walls and trees hide people, even up close, but water and furniture don't", () => {
  const behindBlock = { x: 900, y: 820 };
  expect(canSee(viewer, behindBlock, field([21, 20, Tile.Wall]))).toBe(false);
  expect(canSee(viewer, behindBlock, field([21, 20, Tile.Tree]))).toBe(false);
  expect(canSee(viewer, behindBlock, field([21, 20, Tile.Water]))).toBe(true);
  expect(canSee(viewer, behindBlock, field([21, 20, Tile.Furniture]))).toBe(true);
});

test("a look never slips between two walls that touch at a corner", () => {
  const map = field([21, 20, Tile.Wall], [20, 21, Tile.Wall]);
  const diagonal = Math.SQRT1_2;
  expect(sightDistance(map, viewer, diagonal, diagonal, 400)).toBeLessThan(40);
});

test("a swimmer has no torch, so only sees what is close, but all the way round", () => {
  const lake = field();
  lake.tiles.fill(Tile.Water);
  expect(canSee(viewer, pointAt(0, 300), lake)).toBe(false);
  expect(canSee(viewer, pointAt(Math.PI, 140), lake)).toBe(true);
  // Someone on land can still see out across the water.
  lake.tiles[20 * 40 + 20] = Tile.Grass;
  expect(canSee(viewer, pointAt(0, 300), lake)).toBe(true);
});
