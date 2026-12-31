import { type GameMap, HORDE, NOBODY } from "@deadseed/shared";
import { expect, test } from "vitest";
import { Dangers } from "./Dangers.ts";

/** Your base is building 0, which has the only door. Someone else's is building 1. */
function start() {
  const door = { building: 0, x: 4, y: 0, width: 2, height: 1 };
  const map = { doors: [door] } as unknown as GameMap;
  const yours = { building: 0, holder: 0, taker: NOBODY as number };
  const theirs = { building: 1, holder: 1, taker: NOBODY as number };
  const wave = { building: NOBODY as number, secondsLeft: 0 };
  const health = { isOpen: false, health: 100 };
  const doors = { get: () => health } as never;
  const dangers = new Dangers({ map, squad: 0, bases: [yours, theirs], wave, doors });
  return { yours, theirs, wave, health, dangers };
}

test("nothing is wrong until something happens", () => {
  expect(start().dangers.update(16)).toEqual([]);
});

test("a wave is a danger from its first warning until it is over", () => {
  const { dangers, wave } = start();
  Object.assign(wave, { building: 0, secondsLeft: 20 });
  expect(dangers.update(16)).toEqual([{ building: 0, doors: [], secondsLeft: 20 }]);
  wave.secondsLeft = 0;
  expect(dangers.update(16)).toEqual([{ building: 0, doors: [], secondsLeft: 0 }]);
  wave.building = NOBODY;
  expect(dangers.update(16)).toEqual([]);
});

test("only your own bases are your problem", () => {
  const { dangers, wave, theirs } = start();
  Object.assign(wave, { building: 1, secondsLeft: 20 });
  theirs.taker = HORDE;
  expect(dangers.update(16)).toEqual([]);
});

test("someone taking your base is a danger", () => {
  const { dangers, yours } = start();
  yours.taker = 1;
  expect(dangers.update(16)).toHaveLength(1);
});

test("a damaged door is a danger for a while, and repairing it isn't", () => {
  const { dangers, health } = start();
  health.health = 90;
  const danger = { building: 0, doors: [{ x: 200, y: 20 }], secondsLeft: 0 };
  expect(dangers.update(16)).toEqual([danger]);
  health.health = 95;
  expect(dangers.update(5000)).toEqual([danger]);
  expect(dangers.update(2000)).toEqual([]);
});

test("damage from before a base was yours doesn't count", () => {
  const { dangers, health, yours } = start();
  yours.holder = 1;
  health.health = 50;
  dangers.update(16);
  yours.holder = 0;
  expect(dangers.update(16)).toEqual([]);
});
