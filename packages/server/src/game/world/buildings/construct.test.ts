import { BuildingKind, createRandom } from "@deadseed/shared";
import { expect, test } from "vitest";
import { construct } from "./construct.ts";
import { plans } from "./plans.ts";

test.each(Object.entries(BuildingKind))(
  "even the smallest %s fits every room it must have",
  (_, kind) => {
    const { width, height, mustHave } = plans[kind];
    for (let seed = 0; seed < 200; seed++) {
      const grid = { size: 40, tiles: new Uint8Array(40 * 40) };
      const building = { kind, x: 10, y: 10, width: width[0], height: height[0] };
      const { rooms } = construct(grid, building, createRandom(seed));
      expect(rooms.length).toBeGreaterThanOrEqual(mustHave.length);
    }
  },
);
