import {
  Condition,
  canSee,
  createRandom,
  type GameMap,
  isBlocked,
  isInBuilding,
  Tile,
  tuning,
  ZombieKind,
} from "@deadseed/shared";
import { MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Doors } from "../Doors.ts";
import { personAt } from "../testing.ts";
import { horde, zombieKinds } from "../tuning.ts";
import { generateMap } from "../world/generateMap.ts";
import { townSquare } from "../world/places.ts";
import { findShelters, placeIn } from "../world/shelters.ts";
import { Horde } from "./Horde.ts";

function startHorde(map: GameMap, seed = 1, mostAlive = 60) {
  const { doors: doorStates, zombies } = new MatchState();
  const doors = new Doors(map, doorStates, { of: () => new Set(), openTo: () => new Set() });
  const theHorde = new Horde({
    map,
    doors,
    states: zombies,
    random: createRandom(seed),
    mostAlive,
    hasNests: false,
  });
  return { theHorde, zombies, doors, doorStates };
}

function emptyMap(): GameMap {
  return {
    size: 40,
    tiles: new Uint8Array(40 * 40),
    artSeed: 0,
    biome: "town",
    buildings: [],
    doors: [],
    furniture: [],
  };
}

test("zombies arrive out of sight, up to the limit, and all reach a player who stands still", () => {
  for (let number = 0; number < 8; number++) {
    const map = generateMap(`map-${number}`);
    const { x, y } = townSquare(map);
    const person = personAt(x, y);
    person.bite = () => {};
    const { theHorde, zombies } = startHorde(map, number);
    const known = new Set<string>();
    for (let tick = 0; tick < 30 * 90; tick++) {
      theHorde.step([person]);
      for (const [id, state] of zombies) {
        if (!known.has(id)) expect(canSee(person.state, state, map)).toBe(false);
        known.add(id);
        expect(isBlocked(map, state.x, state.y)).toBe(false);
      }
    }
    expect(zombies.size).toBe(horde.perPlayer);
    for (const state of zombies.values()) {
      expect(Math.hypot(state.x - x, state.y - y)).toBeLessThan(80);
    }
  }
});

test("the same secret seed gives the same horde", () => {
  const map = generateMap("map-3");
  const play = (seed: number): number[] => {
    const { theHorde, zombies } = startHorde(map, seed);
    const people = [personAt(1280, 1280)];
    for (let tick = 0; tick < 600; tick++) theHorde.step(people);
    return [...zombies.values()].flatMap(({ x, y }) => [x, y]);
  };
  expect(play(5)).toEqual(play(5));
  expect(play(5)).not.toEqual(play(6));
});

test("zombies swim after people, slightly faster than people can swim", () => {
  const map = emptyMap();
  map.tiles.fill(Tile.Water);
  const { theHorde, zombies } = startHorde(map, 1, 1);
  const person = personAt(800, 800);
  let fastest = 0;
  let last: { x: number; y: number } | undefined;
  for (let tick = 0; tick < 400; tick++) {
    theHorde.step([person]);
    const [state] = zombies.values();
    if (state && last) fastest = Math.max(fastest, Math.hypot(state.x - last.x, state.y - last.y));
    last = state && { x: state.x, y: state.y };
  }
  const { swimming } = zombieKinds[ZombieKind.Walker].speedPerSecond;
  expect(swimming).toBeGreaterThan(tuning.player.stances.swimming.speedPerSecond);
  expect(fastest * 30).toBeGreaterThan(swimming * (1 - horde.speedVaries) * 0.99);
  expect(person.state.health).toBeLessThan(tuning.player.mostHealth);
});

test("a body lies there for a while, then goes, and another zombie takes its place", () => {
  const map = emptyMap();
  const { theHorde, zombies } = startHorde(map, 1, 1);
  const people = [personAt(800, 800)];
  while (zombies.size === 0) theHorde.step(people);
  const [first] = zombies.values();
  if (!first) throw new Error("No zombie arrived");
  for (let shot = 0; shot < 3; shot++) theHorde.living[0]?.beShot(19, 0, map);
  expect([first.condition, first.hits]).toEqual([Condition.Dead, 3]);
  const { x } = first;
  for (let tick = 0; tick < horde.ticksBodiesLast; tick++) theHorde.step(people);
  expect(first.x).toBe(x);
  expect([...zombies.values()]).toContain(first);
  theHorde.step(people);
  expect([...zombies.values()]).not.toContain(first);
  expect(zombies.size).toBe(1);
});

test("zombies stay out of a base until they have broken a door down", () => {
  const map = generateMap("map-3");
  const [shelter] = findShelters(map, createRandom(1));
  if (!shelter) throw new Error("There is nowhere to live");
  const { x, y } = placeIn(map, shelter, { people: [], dangers: [] });
  const person = personAt(x, y);
  person.bite = () => {};
  const { theHorde, doors, doorStates, zombies } = startHorde(map);
  const isAnyInside = (): boolean =>
    [...zombies.values()].some((zombie) => isInBuilding(map, shelter.building, zombie));
  const isBrokenInto = (): boolean => [...doorStates.values()].some(({ health }) => health === 0);
  let ticks = 0;
  while (!isBrokenInto() && ticks < 30 * 600) {
    expect(isAnyInside()).toBe(false);
    doors.step([person], []);
    theHorde.step([person]);
    ticks++;
  }
  expect(ticks).toBeGreaterThan(30 * 60);
  expect(ticks).toBeLessThan(30 * 400);
  for (let tick = 0; tick < 30 * 20; tick++) theHorde.step([person]);
  expect(isAnyInside()).toBe(true);
});
