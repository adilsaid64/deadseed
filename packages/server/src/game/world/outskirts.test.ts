import { isBuilt, tileAt, tuning } from "@deadseed/shared";
import { expect, test } from "vitest";
import { generateMap } from "./generateMap.ts";
import { findOutskirts } from "./outskirts.ts";

const { tileSize } = tuning.world;

test("every map has open ground by its edge, on more than one side", () => {
  for (let number = 0; number < 40; number++) {
    const map = generateMap(`outskirts-${number}`);
    const outskirts = findOutskirts(map);
    const middle = (map.size / 2) * tileSize;
    const quarters = outskirts.map(({ x, y }) => `${x < middle}/${y < middle}`);
    expect(new Set(quarters).size).toBeGreaterThan(1);
    for (const { x, y } of outskirts) {
      expect(isBuilt(tileAt(map, Math.floor(x / tileSize), Math.floor(y / tileSize)))).toBe(false);
      expect(Math.max(Math.abs(x - middle), Math.abs(y - middle))).toBeGreaterThan(middle / 2);
    }
  }
});
