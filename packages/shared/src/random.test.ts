import { expect, test } from "vitest";
import { createRandom, hashText } from "./random.ts";

function take(count: number, seed: number): number[] {
  const random = createRandom(seed);
  return Array.from({ length: count }, random);
}

test("the same seed always gives the same numbers", () => {
  expect(take(1000, hashText("k7x2"))).toEqual(take(1000, hashText("k7x2")));
});

test("different seeds give different numbers", () => {
  expect(take(10, hashText("k7x2"))).not.toEqual(take(10, hashText("k7x3")));
});

test("matches the prototype's generator, so its maps can be carried across", () => {
  // Worked out by running the original functions in deadseed.html.
  expect(hashText("deadseed")).toBe(1761805978);
  expect(take(3, hashText("deadseed"))).toEqual([
    0.7364044568967074, 0.7485491181723773, 0.09879575809463859,
  ]);
});

test("numbers stay from 0 up to 1 and are evenly spread", () => {
  const numbers = take(10_000, 1);
  expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...numbers)).toBeLessThan(1);
  const average = numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
  expect(average).toBeCloseTo(0.5, 1);
});
