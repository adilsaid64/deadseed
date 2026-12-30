import { expect, test } from "vitest";
import { byRank } from "./ranking.ts";

test("points matter most, then bases, and the same of both is a draw", () => {
  const [ahead, behind, more] = [
    { points: 9, bases: 1 },
    { points: 5, bases: 1 },
    { points: 5, bases: 3 },
  ];
  expect([behind, more, ahead].sort(byRank)).toEqual([ahead, more, behind]);
  expect(byRank(ahead, { ...ahead })).toBe(0);
});
