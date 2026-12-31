import {
  BuildingKind,
  type Doorway,
  type GameMap,
  Item,
  isBlocked,
  type Point,
  setDoor,
  TICKS_PER_SECOND,
  Tile,
  tuning,
} from "@deadseed/shared";
import { MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Doors } from "./Doors.ts";
import type { Survivor } from "./Survivor.ts";
import { personAt } from "./testing.ts";
import { gunDamage, doors as rules } from "./tuning.ts";
import { fill } from "./world/grid.ts";

const { tileSize } = tuning.world;
const building = { kind: BuildingKind.Hospital, x: 10, y: 10, width: 10, height: 8 };
/** Who lives there, and who doesn't. */
const [HOME_SQUAD, ENEMY_SQUAD] = [0, 1];
/** At the bottom of the base, in the middle. */
const doorway: Doorway = { building: 0, x: 14, y: 17, width: 2, height: 1 };
const middle = { x: 15 * tileSize, y: 17.5 * tileSize };
const [inside, outside] = [
  { x: middle.x, y: middle.y - 70 },
  { x: middle.x, y: middle.y + 70 },
];

function lockedBase({ isHeld = true } = {}) {
  const map: GameMap = {
    size: 40,
    tiles: new Uint8Array(40 * 40),
    artSeed: 0,
    biome: "town",
    buildings: [building],
    doors: [doorway],
    furniture: [],
  };
  fill(map, building, Tile.Wall);
  fill(map, { x: 11, y: 11, width: 8, height: 6 }, Tile.Floor);
  setDoor(map, doorway, false);
  const states = new MatchState().doors;
  const doors = new Doors(map, states, {
    of: (squad) => new Set(isHeld && squad === HOME_SQUAD ? [0] : []),
    openTo: (squad) => new Set(!isHeld || squad === HOME_SQUAD ? [0] : []),
  });
  const state = states.get("0");
  if (!state) throw new Error("There is no door");
  return { map, doors, state };
}

function stranger(x: number, y: number): Survivor {
  return personAt(x, y, { squad: ENEMY_SQUAD });
}

function resident(x: number, y: number): Survivor {
  return personAt(x, y, { squad: HOME_SQUAD });
}

const [UP, DOWN] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
];
const STILL = { x: 0, y: 0 };

test("a door opens for those who live there as they walk into it, and shuts behind them", () => {
  const { map, doors, state } = lockedBase();
  const friend = resident(middle.x, middle.y - 40);
  friend.walking = DOWN;
  doors.step([friend], []);
  expect(state.isOpen).toBe(true);
  expect(isBlocked(map, middle.x, middle.y)).toBe(false);

  friend.state.assign(outside);
  for (let tick = 0; tick < rules.staysOpenForTicks; tick++) doors.step([friend], []);
  expect(state.isOpen).toBe(false);
  expect(isBlocked(map, middle.x, middle.y)).toBe(true);
});

test("standing beside a door or walking past it leaves it shut, and so does an enemy", () => {
  const { doors, state } = lockedBase();
  const friend = resident(middle.x, middle.y - 40);
  for (const walking of [STILL, UP, { x: 1, y: 0 }]) {
    friend.walking = walking;
    doors.step([friend], []);
    expect(state.isOpen).toBe(false);
  }
  const enemy = stranger(middle.x, middle.y + 40);
  enemy.walking = UP;
  doors.step([enemy], []);
  expect(state.isOpen).toBe(false);
});

test("the doors of a base that nobody holds open for anyone", () => {
  const { doors, state } = lockedBase({ isHeld: false });
  const visitor = stranger(middle.x, middle.y + 40);
  visitor.walking = UP;
  doors.step([visitor], []);
  expect(state.isOpen).toBe(true);
});

test("a door never shuts on anyone", () => {
  const { doors, state } = lockedBase();
  const wait = (people: readonly Survivor[], zombies: readonly Point[]): void => {
    for (let tick = 0; tick < rules.staysOpenForTicks * 2; tick++) doors.step(people, zombies);
  };
  const friend = resident(middle.x, middle.y);
  wait([friend], []);
  expect(state.isOpen).toBe(true);
  friend.state.assign(inside);
  wait([friend, stranger(middle.x, middle.y)], []);
  expect(state.isOpen).toBe(true);
  wait([friend], [middle]);
  expect(state.isOpen).toBe(true);
  wait([friend], []);
  expect(state.isOpen).toBe(false);
});

const pistolPerTick = gunDamage[Item.Pistol] / tuning.items[Item.Pistol].ticksBetweenShots;

/** How many seconds someone with a pistol needs, or `undefined` if they aren't getting anywhere. */
function secondsToBreak(doors: Doors, eachTick: () => void): number | undefined {
  let owed = 0;
  for (let tick = 0; tick < 200 * TICKS_PER_SECOND; tick++) {
    owed += pistolPerTick;
    if (owed >= gunDamage[Item.Pistol]) {
      owed -= gunDamage[Item.Pistol];
      if (!doors.damageAt(middle, gunDamage[Item.Pistol])) return tick / TICKS_PER_SECOND;
    }
    eachTick();
  }
  return undefined;
}

test("breaking in alone takes over a minute, and then the door is beyond repair until someone takes the base", () => {
  const { map, doors, state } = lockedBase();
  const friend = resident(inside.x, inside.y);
  expect(secondsToBreak(doors, () => doors.step([friend], []))).toBeGreaterThan(60);
  expect(state).toMatchObject({ health: 0, isOpen: true });
  expect(isBlocked(map, middle.x, middle.y)).toBe(false);
  doors.repair(friend);
  doors.step([friend], []);
  expect(state).toMatchObject({ health: 0, isOpen: true });

  doors.replace(0);
  doors.step([friend], []);
  expect(state).toMatchObject({ health: 100, isOpen: false });
  expect(isBlocked(map, middle.x, middle.y)).toBe(true);
});

test("a broken door comes back once its base has been safe for a while", () => {
  const { map, doors, state } = lockedBase();
  const friend = resident(inside.x, inside.y);
  const wait = (ticks: number, people: readonly Survivor[], zombies: readonly Point[]): void => {
    for (let tick = 0; tick < ticks; tick++) doors.step([friend, ...people], zombies);
  };
  doors.damageAt(middle, rules.health);
  // Not while an enemy is in there or at the door, however long that is.
  wait(rules.safeForTicks * 2, [stranger(inside.x, inside.y)], []);
  expect(state.health).toBe(0);
  wait(rules.safeForTicks * 2, [], [outside]);
  expect(state.health).toBe(0);
  // Coming back starts the wait again.
  wait(rules.safeForTicks - 1, [], []);
  wait(1, [], [outside]);
  wait(rules.safeForTicks - 1, [], []);
  expect(state.health).toBe(0);

  const farAway = { x: middle.x, y: middle.y + rules.safeDistance + 2 * tileSize };
  wait(2, [], [farAway]);
  expect(state).toMatchObject({ health: 100, isOpen: false });
  expect(isBlocked(map, middle.x, middle.y)).toBe(true);
  // The new one can be broken like the first.
  doors.damageAt(middle, rules.health);
  wait(rules.safeForTicks - 1, [], []);
  expect(state).toMatchObject({ health: 0, isOpen: true });
});

test("someone who keeps repairing holds off a pistol", () => {
  const { doors, state } = lockedBase();
  const friend = resident(middle.x, middle.y - 35);
  const broken = secondsToBreak(doors, () => {
    doors.repair(friend);
    doors.step([friend], []);
    expect(state.isOpen).toBe(false);
  });
  expect(broken).toBeUndefined();
  expect(state.health).toBeGreaterThan(95);
});

test("even a scratch can be repaired", () => {
  const { doors, state } = lockedBase();
  const friend = resident(inside.x, inside.y);
  doors.damageAt(middle, 1);
  expect(state.health).toBe(99);
  doors.repair(friend);
  doors.step([friend], []);
  expect(state.health).toBe(100);
});

test("a repair needs someone from that base, close by, and more hands are no faster", () => {
  const healthAfter = (people: readonly Survivor[]): number => {
    const { doors, state } = lockedBase();
    doors.damageAt(middle, 3000);
    for (let tick = 0; tick < 150; tick++) {
      for (const person of people) doors.repair(person);
      doors.step([], []);
    }
    return state.health;
  };
  const friend = resident(inside.x, inside.y);
  expect(healthAfter([])).toBe(50);
  expect(healthAfter([stranger(outside.x, outside.y)])).toBe(50);
  expect(healthAfter([resident(inside.x, inside.y - 60)])).toBe(50);
  expect(healthAfter([friend])).toBe(60);
  expect(healthAfter([friend, resident(outside.x, outside.y)])).toBe(60);
});

test("a slow phone repairs as fast as any other, though its inputs arrive in batches", () => {
  const healthAfter = (people: number, batch: number): number => {
    const { doors, state } = lockedBase();
    const friend = resident(inside.x, inside.y);
    doors.damageAt(middle, 3000);
    for (let tick = 1; tick <= 150; tick++) {
      const repairs = tick % batch === 0 ? batch * people : 0;
      for (let repair = 0; repair < repairs; repair++) doors.repair(friend);
      doors.step([], []);
    }
    return state.health;
  };
  expect(healthAfter(1, 1)).toBe(60);
  expect(healthAfter(1, 3)).toBe(60);
  // Taking turns to send them doesn't help either.
  expect(healthAfter(2, 3)).toBe(60);
});
