import {
  canSee,
  createRandom,
  isBlocked,
  isInBuilding,
  type Point,
  ZombieKind,
} from "@deadseed/shared";
import { MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Doors } from "../Doors.ts";
import { personAt } from "../testing.ts";
import { nests } from "../tuning.ts";
import { generateMap } from "../world/generateMap.ts";
import { townSquare } from "../world/places.ts";
import { findShelters } from "../world/shelters.ts";
import { Horde } from "./Horde.ts";

const { Brute, Runner, Walker } = ZombieKind;

/** One person, and one base with its doors shut. */
function startRaid(mapCode: string, kinds: readonly ZombieKind[], place?: Point) {
  const map = generateMap(mapCode);
  const { doors: doorStates, zombies } = new MatchState();
  const doors = new Doors(map, doorStates, { of: () => new Set(), openTo: () => new Set() });
  const random = createRandom(1);
  const horde = new Horde({ map, doors, states: zombies, random, mostAlive: 0, hasNests: true });
  const [base] = findShelters(map, createRandom(1));
  const [middle] = base?.places ?? [];
  if (!base || !middle) throw new Error("There is no base");
  const { x, y } = place ?? townSquare(map);
  const person = personAt(x, y);
  person.bite = () => {};
  const isInside = (at: Point): boolean => isInBuilding(map, base.building, at);
  const step = (): void => {
    doors.step(
      [person],
      horde.living.map(({ state }) => state),
    );
    horde.step([person]);
  };
  const send = (): void => horde.raid(base.index, middle, kinds, [person]);
  return { map, base, middle, horde, zombies, person, isInside, step, send, doorStates };
}

const PACK = [Walker, Walker, Runner, Walker, Runner, Brute, Brute, Brute];

test("a raid sets out together and unseen, then breaks into its base", () => {
  for (let number = 0; number < 20; number++) {
    const { map, horde, zombies, person, isInside, step, send } = startRaid(`raid-${number}`, PACK);
    // Nobody is anywhere near to distract them.
    person.state.assign({ x: 20, y: 20 });
    send();
    expect([...zombies.values()].map(({ kind }) => kind)).toEqual(PACK);
    const [first] = zombies.values();
    for (const zombie of zombies.values()) {
      expect(canSee(person.state, zombie, map)).toBe(false);
      expect(isBlocked(map, zombie.x, zombie.y)).toBe(false);
      expect(isInside(zombie)).toBe(false);
      expect(Math.hypot(zombie.x - (first?.x ?? 0), zombie.y - (first?.y ?? 0))).toBeLessThan(400);
    }
    let seconds = 0;
    while (![...zombies.values()].some(isInside) && seconds < 120) {
      for (let tick = 0; tick < 30; tick++) step();
      seconds++;
    }
    // Long enough for someone to get there, but not so long that they can ignore it.
    expect(seconds).toBeGreaterThan(12);
    expect(seconds).toBeLessThan(75);
    expect(horde.isRaiding).toBe(true);
  }
});

test("they carry on with nobody alive, and go for anyone who comes close", () => {
  const { horde, zombies, person, middle, step, send } = startRaid("raid-1", [Walker, Walker]);
  send();
  const [zombie] = zombies.values();
  if (!zombie) throw new Error("None came");
  const farFrom = (place: Point): number => Math.hypot(zombie.x - place.x, zombie.y - place.y);
  person.beShot(1000);
  const atFirst = { x: zombie.x, y: zombie.y };
  for (let tick = 0; tick < 60; tick++) step();
  expect(farFrom(atFirst)).toBeGreaterThan(80);

  person.returnAt({ x: atFirst.x, y: atFirst.y });
  const before = farFrom(atFirst);
  for (let tick = 0; tick < 30; tick++) step();
  expect(farFrom(atFirst)).toBeLessThan(before);
  expect(farFrom(middle)).toBeGreaterThan(0);
  expect(horde.isRaiding).toBe(true);
});

test("brutes take up more room than others", () => {
  const { map, horde, person, middle, step, send } = startRaid("raid-1", [
    Brute,
    Brute,
    Walker,
    Walker,
  ]);
  send();
  person.beShot(1000);
  const [brute, otherBrute, walker, otherWalker] = horde.living;
  if (!brute || !otherBrute || !walker || !otherWalker) throw new Error("Some are missing");
  const gapOf = (one: Point, other: Point): number => Math.hypot(one.x - other.x, one.y - other.y);
  for (const { state } of horde.living) state.assign({ x: middle.x, y: middle.y });
  for (let tick = 0; tick < 90; tick++) step();
  expect(isBlocked(map, brute.state.x, brute.state.y)).toBe(false);
  // They all want to be in the same place, so everyone is squeezed a little.
  const walkerGap = gapOf(walker.state, otherWalker.state);
  expect(walkerGap).toBeGreaterThan(10);
  expect(gapOf(brute.state, otherBrute.state)).toBeGreaterThan(walkerGap * 1.25);
});

test("a raid is over once they are all dead", () => {
  const { map, horde, person, send } = startRaid("raid-1", [Walker, Runner]);
  send();
  for (const zombie of horde.living) zombie.beShot(1000, 0, map);
  horde.step([person]);
  expect(horde.isRaiding).toBe(false);
});

test("once they have a base, those inside settle down in it with some more", () => {
  const { base, middle, horde, zombies, person, isInside, send } = startRaid("raid-1", PACK);
  send();
  const [first] = horde.living;
  first?.state.assign({ x: middle.x, y: middle.y });
  horde.infest(base.index, [person]);
  expect(horde.isRaiding).toBe(false);
  expect(first?.isAsleep).toBe(true);
  expect([...zombies.values()].filter(isInside)).toHaveLength(nests.startWith);
});
