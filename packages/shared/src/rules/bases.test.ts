import { expect, test } from "vitest";
import { buildingsOf, buildingsOpenTo, doorwaysOf, NOBODY } from "./bases.ts";

const bases = [
  { building: 4, holder: 1 },
  { building: 7, holder: NOBODY },
  { building: 9, holder: 1 },
];

test("a squad's doors are those of every base it holds", () => {
  const door = (building: number) => ({ building, x: 0, y: 0, width: 1, height: 1 });
  const own = buildingsOf(1, bases);
  expect([...own]).toEqual([4, 9]);
  expect(doorwaysOf(own, [door(4), door(7), door(9), door(9)])).toHaveLength(3);
  expect(buildingsOf(0, bases).size).toBe(0);
});

test("doors open for whoever holds the base, or for anyone if nobody does", () => {
  expect([...buildingsOpenTo(1, bases)]).toEqual([4, 7, 9]);
  expect([...buildingsOpenTo(0, bases)]).toEqual([7]);
});
