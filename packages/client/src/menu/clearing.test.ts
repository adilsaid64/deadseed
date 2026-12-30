import { blocksMoving, tileAtPoint } from "@deadseed/shared";
import { expect, test } from "vitest";
import { CLEARING_MIDDLE, growClearing } from "./clearing.ts";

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
