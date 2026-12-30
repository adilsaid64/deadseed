import { blocksMoving, createRandom, isBlocked, tileAtPoint } from "@deadseed/shared";
import { expect, test } from "vitest";
import { CLEARING_MIDDLE, growClearing } from "./clearing.ts";
import { Lurker } from "./Lurker.ts";

const SEEDS = Array.from({ length: 40 }, (_, seed) => seed * 7919);

test("the survivor always has open ground around them", () => {
  for (const seed of SEEDS) {
    const map = growClearing(seed);
    for (let angle = 0; angle < Math.PI * 2; angle += 0.3) {
      const x = CLEARING_MIDDLE.x + Math.cos(angle) * 100;
      const y = CLEARING_MIDDLE.y + Math.sin(angle) * 100;
      expect(blocksMoving(tileAtPoint(map, x, y))).toBe(false);
    }
  }
});

test("zombies keep wandering in the dark, without walking into things or the survivor", () => {
  for (const seed of SEEDS) {
    const map = growClearing(seed);
    const lurker = new Lurker(map, CLEARING_MIDDLE, seed, createRandom(seed));
    const visited = new Set<string>();
    for (let frame = 0; frame < 3000; frame++) {
      lurker.move(false, 33);
      const { x, y } = lurker.place;
      expect(isBlocked(map, x, y)).toBe(false);
      expect(Math.hypot(x - CLEARING_MIDDLE.x, y - CLEARING_MIDDLE.y)).toBeGreaterThan(60);
      visited.add(`${Math.floor(x / 40)},${Math.floor(y / 40)}`);
    }
    expect(visited.size).toBeGreaterThan(5);
  }
});

test("zombies creep towards the torch, but stop before they reach it", () => {
  const map = growClearing(1);
  const lurker = new Lurker(map, CLEARING_MIDDLE, Math.PI, createRandom(1));
  for (let frame = 0; frame < 1500; frame++) lurker.move(true, 33);
  const { x, y } = lurker.place;
  const distance = Math.hypot(x - CLEARING_MIDDLE.x, y - CLEARING_MIDDLE.y);
  expect(distance).toBeGreaterThan(150);
  expect(distance).toBeLessThan(171);
});
