import { expect, test } from "vitest";
import { Condition } from "../kinds.ts";
import { door, world } from "../tuning.ts";
import type { Area, Doorway } from "../world/map.ts";
import { distanceToArea, nextRepair, setDoor } from "./doors.ts";
import { act, bodyAt, openField, still } from "./testing.ts";

const { tileSize } = world;
const home: Area = { x: 10, y: 10, width: 10, height: 8 };
const left: Doorway = { building: 0, x: 10, y: 13, width: 1, height: 2 };
const right: Doorway = { building: 0, x: 19, y: 13, width: 1, height: 2 };
const elsewhere: Doorway = { building: 1, x: 9, y: 13, width: 1, height: 2 };
const besideLeft = { x: 11 * tileSize + 20, y: 14 * tileSize, condition: Condition.Up };

const strengths = (...health: number[]) =>
  new Map(health.map((each, index) => [String(index), { health: each }]));

test("the nearest damaged door of your own base is the one you repair", () => {
  const doors = [left, right, elsewhere];
  const next = (...health: number[]) => nextRepair(besideLeft, 0, doors, strengths(...health));
  expect(next(50, 50, 50)).toBe(0);
  expect(next(100, 50, 50)).toBeUndefined();
  expect(next(0, 100, 100)).toBeUndefined();
  expect(next()).toBeUndefined();
  const dead = { ...besideLeft, condition: Condition.Dead };
  expect(nextRepair(dead, 0, doors, strengths(50))).toBeUndefined();
  const farOff = { ...besideLeft, x: 11 * tileSize + door.repairsWithin };
  expect(nextRepair(farOff, 0, doors, strengths(50))).toBeUndefined();
});

test("a doorway is measured from its edge", () => {
  expect(distanceToArea({ x: 10.5 * tileSize, y: 14 * tileSize }, left)).toBe(0);
  expect(distanceToArea(besideLeft, left)).toBe(20);
});

test("a shut door only lets through those who live behind it", () => {
  const map = openField();
  setDoor(map, left, false);
  const endsAt = (own?: Area): number => {
    const body = bodyAt(8 * tileSize, 14 * tileSize);
    for (let tick = 0; tick < 60; tick++) act(body, { ...still, moveX: 1 }, map, undefined, own);
    return body.x;
  };
  expect(endsAt(home)).toBeGreaterThan(11 * tileSize);
  expect(endsAt()).toBeLessThan(10 * tileSize);
  expect(endsAt({ ...home, x: 25 })).toBeLessThan(10 * tileSize);
});

test("nobody fires while repairing", () => {
  const body = bodyAt(400, 400);
  expect(act(body, { ...still, use: true, repair: true }, openField())).toBeUndefined();
  expect(act(body, { ...still, use: true }, openField())).toBeDefined();
});
