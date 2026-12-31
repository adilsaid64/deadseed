import { type GameMap, NOBODY } from "@deadseed/shared";
import { expect, test } from "vitest";
import type { Danger } from "./Dangers.ts";
import { whereToGo } from "./whereToGo.ts";

/** Three bases in a row, 800 apart. You hold the first. */
const map = {
  buildings: [0, 20, 40].map((x) => ({ x, y: 0, width: 10, height: 10 })),
} as unknown as GameMap;
const bases = [0, NOBODY, 1].map((holder, building) => ({ building, holder }));
const calm = {
  map,
  bases,
  squad: 0,
  you: { x: 600, y: 200 },
  inside: NOBODY,
  dangers: [] as Danger[],
  lastCapture: NOBODY,
};
const wave = { building: 0, need: "protect" as const, doors: [], secondsLeft: 9 };
const door = { x: 400, y: 200 };

const pointsTo = (situation: Partial<typeof calm>) =>
  whereToGo({ ...calm, ...situation }).map(({ purpose, building }) => [purpose, building]);

test("you are sent to the nearest base that isn't yours", () => {
  expect(pointsTo({})).toEqual([["capture", 1]]);
  expect(pointsTo({ you: { x: 1700, y: 200 } })).toEqual([["capture", 2]]);
});

test("between two bases, it doesn't keep changing its mind", () => {
  const you = { x: 1420, y: 200 };
  expect(pointsTo({ you, lastCapture: 1 })).toEqual([["capture", 1]]);
  expect(pointsTo({ you, lastCapture: 2 })).toEqual([["capture", 2]]);
});

test("there is no arrow to the base that you are already taking", () => {
  expect(pointsTo({ inside: 1 })).toEqual([]);
});

test("a base in danger comes first, with how long you have", () => {
  const [first, second] = whereToGo({ ...calm, dangers: [wave] });
  expect(first).toEqual({
    building: 0,
    purpose: "protect",
    at: { x: 200, y: 200 },
    secondsLeft: 9,
  });
  expect(second?.purpose).toBe("capture");
});

test("once you are inside, only a door that is being damaged is pointed out", () => {
  const purposes = (doors: (typeof door)[]) =>
    whereToGo({ ...calm, inside: 0, dangers: [{ ...wave, need: "defend", doors }] })
      .filter(({ purpose }) => purpose === "defend")
      .map(({ at }) => at);
  expect(purposes([])).toEqual([]);
  expect(purposes([door])).toEqual([door]);
});

test("while you are losing a base, you are sent to whoever is inside and not to a door", () => {
  const losing = { ...wave, need: "save" as const, doors: [door] };
  const [first] = whereToGo({ ...calm, dangers: [losing] });
  expect(first).toMatchObject({ purpose: "save", at: { x: 200, y: 200 } });
  expect(pointsTo({ inside: 0, dangers: [losing] })).toEqual([["capture", 1]]);
});
