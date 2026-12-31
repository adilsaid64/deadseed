import { createRandom, HORDE, NOBODY, type Point, TICKS_PER_SECOND } from "@deadseed/shared";
import { MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Bases } from "./Bases.ts";
import type { Survivor } from "./Survivor.ts";
import { personAt } from "./testing.ts";
import { conquest } from "./tuning.ts";
import { generateMap } from "./world/generateMap.ts";
import { townSquare } from "./world/places.ts";
import { findShelters } from "./world/shelters.ts";

const map = generateMap("map-3");
const outside = townSquare(map);
const nobodyNear = { people: [], dangers: [] };

/** Squads 0 and 1 have settled in the first two bases. */
function startBases() {
  const { bases: states } = new MatchState();
  const changed: number[] = [];
  const bases = new Bases({
    map,
    states,
    random: createRandom(1),
    onNewHolder: (building) => changed.push(building),
  });
  bases.settle(0);
  bases.settle(1);
  const [first, second, spare] = states;
  if (!first || !second || !spare) throw new Error("There aren't enough bases");
  const wait = (
    people: readonly Survivor[],
    ticks: number,
    zombies: readonly Point[] = [],
  ): void => {
    for (let tick = 0; tick < ticks; tick++) bases.step(people, zombies);
  };
  changed.length = 0;
  return { bases, changed, first, second, spare, wait };
}

/** Someone standing in the first base. */
function inside(squad: number): Survivor {
  const [shelter] = findShelters(map, createRandom(1));
  const [place] = shelter?.places ?? [];
  if (!place) throw new Error("There is no room in there");
  return personAt(place.x, place.y, { squad });
}

const half = conquest.ticksToTake / 2;

test("an enemy with a base to themselves for long enough takes it", () => {
  const { bases, changed, first, wait } = startBases();
  const enemy = inside(1);
  wait([enemy], half);
  expect(first).toMatchObject({ holder: 0, taker: 1, isBeingTaken: true, taken: 50 });
  wait([enemy], half);
  expect(first).toMatchObject({ holder: 1, taker: NOBODY, isBeingTaken: false, taken: 0 });
  expect(changed).toEqual([first.building]);
  expect([bases.of(0).size, bases.of(1).size]).toEqual([0, 2]);
  wait([enemy], half);
  expect(first).toMatchObject({ holder: 1, taker: NOBODY });
});

test("nobody gets anywhere while there is someone to fight, and it drains away afterwards", () => {
  const { first, spare, wait } = startBases();
  const enemy = inside(1);
  wait([enemy], half);
  wait([enemy, inside(0)], TICKS_PER_SECOND);
  wait([enemy, inside(2)], TICKS_PER_SECOND);
  expect(first).toMatchObject({ taker: 1, isBeingTaken: false, taken: 50 });
  wait([], half / 2);
  expect(first).toMatchObject({ taker: 1, isBeingTaken: false, taken: 25 });
  // Someone else has to start again.
  wait([inside(2)], half);
  expect(first).toMatchObject({ taker: 2, taken: 50 });
  wait([], half);
  expect(first).toMatchObject({ holder: 0, taker: NOBODY, taken: 0 });
  expect(spare.holder).toBe(NOBODY);
});

test("a base can't be taken while there is a zombie inside", () => {
  const { first, wait } = startBases();
  const enemy = inside(1);
  wait([enemy], half);
  wait([enemy], half, [enemy.state]);
  expect(first).toMatchObject({ holder: 0, taken: 50, zombies: 1 });
  wait([enemy], half);
  expect(first).toMatchObject({ holder: 1, zombies: 0 });
});

test("zombies with a base to themselves take it for the horde, slower than people", () => {
  const { bases, changed, first, wait } = startBases();
  const { state: zombie } = inside(0);
  wait([inside(0)], conquest.ticksForHordeToTake, [zombie]);
  expect(first).toMatchObject({ holder: 0, taken: 0 });
  wait([], conquest.ticksForHordeToTake / 2, [zombie]);
  expect(first).toMatchObject({ holder: 0, taker: HORDE, isBeingTaken: true, taken: 50 });
  wait([], conquest.ticksForHordeToTake / 2, [zombie]);
  expect(first).toMatchObject({ holder: NOBODY, taker: NOBODY, taken: 0 });
  expect(changed).toEqual([first.building]);
  expect(bases.of(0).size).toBe(0);
  // It is theirs now, so there is nothing more to take.
  wait([], TICKS_PER_SECOND, [zombie]);
  expect(first.taker).toBe(NOBODY);
});

test("you come back in your nearest base, but never with an enemy inside", () => {
  const { bases, second } = startBases();
  const [dead, enemy] = [personAt(outside.x, outside.y), inside(1)];
  expect(bases.placeFor(dead, [], nobodyNear)).toBeDefined();
  expect(bases.placeFor(dead, [inside(0)], nobodyNear)).toBeDefined();
  expect(bases.placeFor(dead, [enemy], nobodyNear)).toBeUndefined();

  second.holder = 0;
  const elsewhere = bases.placeFor(dead, [enemy], nobodyNear);
  expect(elsewhere).toBeDefined();
  const { state } = inside(0);
  dead.state.assign({ x: state.x, y: state.y });
  expect(bases.placeFor(dead, [], nobodyNear)).toEqual({ x: state.x, y: state.y });
  expect(bases.placeFor(dead, [enemy], nobodyNear)).toEqual(elsewhere);
});

test("a squad is given a base once, and loses its bases when nobody is left in it", () => {
  const { bases, changed, first, second, spare } = startBases();
  first.holder = 1;
  bases.settle(0);
  expect(first.holder).toBe(1);
  bases.abandon(1);
  expect([first.holder, second.holder]).toEqual([NOBODY, NOBODY]);
  expect(changed).toEqual([first.building, second.building]);
  // Someone else got there before they arrived.
  spare.holder = 0;
  bases.settle(2);
  expect(spare.holder).toBe(0);
  bases.settle(1);
  expect(second.holder).toBe(1);
});
