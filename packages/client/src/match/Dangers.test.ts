import { type GameMap, HORDE, NOBODY } from "@deadseed/shared";
import { expect, test } from "vitest";
import { Dangers } from "./Dangers.ts";

/** Your base is building 0, which has the only door. Someone else's is building 1. */
function start() {
  const door = { building: 0, x: 4, y: 0, width: 2, height: 1 };
  const map = { doors: [door] } as unknown as GameMap;
  const calm = { taker: NOBODY as number, isBeingTaken: false, zombies: 0 };
  const yours = { ...calm, building: 0, holder: 0 };
  const theirs = { ...calm, building: 1, holder: 1 };
  const wave = { building: NOBODY as number, secondsLeft: 0 };
  const health = { isOpen: false, health: 100 };
  const doors = { get: () => health } as never;
  const bases = [yours, theirs];
  const dangers = new Dangers({ map, squad: 0, bases, wave, doors });
  return { yours, theirs, wave, health, dangers };
}

test("nothing is wrong until something happens", () => {
  expect(start().dangers.update(16)).toEqual([]);
});

test("a wave is a danger from its first warning until it is over", () => {
  const { dangers, wave } = start();
  Object.assign(wave, { building: 0, secondsLeft: 20 });
  expect(dangers.update(16)).toEqual([
    { building: 0, need: "protect", doors: [], secondsLeft: 20 },
  ]);
  wave.secondsLeft = 0;
  expect(dangers.update(16)).toEqual([{ building: 0, need: "protect", doors: [], secondsLeft: 0 }]);
  wave.building = NOBODY;
  expect(dangers.update(16)).toEqual([]);
});

test("only your own bases are your problem", () => {
  const { dangers, wave, theirs } = start();
  Object.assign(wave, { building: 1, secondsLeft: 20 });
  Object.assign(theirs, { taker: HORDE, isBeingTaken: true, zombies: 3 });
  expect(dangers.update(16)).toEqual([]);
});

test("you are only losing a base while someone is getting further with it", () => {
  const { dangers, yours, wave } = start();
  const need = () => dangers.update(16)[0]?.need;
  wave.building = 0;
  yours.zombies = 1;
  expect(need()).toBe("defend");
  Object.assign(yours, { taker: HORDE, isBeingTaken: true });
  expect(need()).toBe("save");
  // Someone is fighting them off.
  yours.isBeingTaken = false;
  expect(need()).toBe("defend");
  Object.assign(yours, { taker: NOBODY, zombies: 0 });
  expect(need()).toBe("protect");
});

test("a base is under attack for a while after a door is damaged, but not repaired", () => {
  const { dangers, health } = start();
  dangers.update(16);
  health.health = 90;
  const danger = { building: 0, need: "defend", doors: [{ x: 200, y: 20 }], secondsLeft: 0 };
  expect(dangers.update(16)).toEqual([danger]);
  health.health = 95;
  expect(dangers.update(5000)).toEqual([danger]);
  expect(dangers.update(2000)).toEqual([]);
});

test("damage from before a base was yours doesn't count", () => {
  const { dangers, health, yours } = start();
  dangers.update(16);
  yours.holder = 1;
  health.health = 50;
  dangers.update(16);
  yours.holder = 0;
  expect(dangers.update(16)).toEqual([]);
});

test("while you are losing a base, the trouble is inside and not at a door", () => {
  const { dangers, health, yours } = start();
  dangers.update(16);
  health.health = 90;
  expect(dangers.update(16)[0]?.doors).toHaveLength(1);
  Object.assign(yours, { taker: 1, isBeingTaken: true });
  expect(dangers.update(16)).toEqual([{ building: 0, need: "save", doors: [], secondsLeft: 0 }]);
});
