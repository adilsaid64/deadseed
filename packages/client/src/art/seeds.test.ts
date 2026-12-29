import { expect, test } from "vitest";
import { Seed } from "./seeds.ts";

test("every detail has its own number", () => {
  const numbers = Object.values(Seed);
  expect(new Set(numbers).size).toBe(numbers.length);
});
