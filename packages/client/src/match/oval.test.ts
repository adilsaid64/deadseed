import { expect, test } from "vitest";
import { keepInside } from "./oval.ts";

const oval = { left: 100, top: 50, width: 400, height: 200 };

test("a point inside stays where it is", () => {
  expect(keepInside(oval, { x: 300, y: 150 })).toEqual({ x: 300, y: 150 });
  expect(keepInside(oval, { x: 420, y: 180 })).toEqual({ x: 420, y: 180 });
});

test("a point outside is pulled to the edge", () => {
  expect(keepInside(oval, { x: 5000, y: 150 })).toEqual({ x: 500, y: 150 });
  expect(keepInside(oval, { x: 300, y: -900 })).toEqual({ x: 300, y: 50 });
});

test("it is pulled straight towards the middle, and misses the corners", () => {
  const { x, y } = keepInside(oval, { x: 1300, y: 1150 });
  expect(x - 300).toBeCloseTo(y - 150);
  expect(x).toBeLessThan(400);
  expect(y).toBeLessThan(250);
});
