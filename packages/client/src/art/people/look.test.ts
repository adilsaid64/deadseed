import { tuning } from "@deadseed/shared";
import { expect, test } from "vitest";
import { palette } from "../../palette.ts";
import { PATTERNS } from "./coat.ts";
import { lookOf } from "./look.ts";

test("someone looks the same on every screen, and different from other people", () => {
  expect(lookOf("abc", 3, 7)).toEqual(lookOf("abc", 3, 7));
  const crowd = Array.from({ length: 200 }, (_, person) => lookOf(`player-${person}`, 3, 7));
  expect(new Set(crowd.map((look) => JSON.stringify(look))).size).toBe(200);
  expect(new Set(crowd.map(({ head }) => head)).size).toBe(10);
  expect(new Set(crowd.map(({ skin }) => skin)).size).toBe(6);
  expect(new Set(crowd.map(({ pattern }) => pattern)).size).toBe(PATTERNS.length);
});

test("everyone in a full match can have clearly different coats", () => {
  const { coats } = palette.person;
  expect(coats).toHaveLength(tuning.match.mostPlayers);
  for (const [index, a] of coats.entries()) {
    for (const b of coats.slice(index + 1)) {
      const difference = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      expect(difference, `${a} and ${b}`).toBeGreaterThan(60);
    }
  }
});
