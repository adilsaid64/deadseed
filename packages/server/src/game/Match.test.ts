import {
  Condition,
  contains,
  createRandom,
  doorId,
  Item,
  type PlayerInput,
  tuning,
} from "@deadseed/shared";
import type { PlayerState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Match } from "./Match.ts";
import { still, townSquare } from "./testing.ts";
import { damageShareToPeople, gunDamage, zombieKinds } from "./tuning.ts";

/** A match with no network. Everyone sees zombies exactly where they are. */
function startMatch(nextInput: (match: Match, id: string) => PlayerInput, secretSeed = 1): Match {
  const answered = new Set<string>();
  const match: Match = new Match(
    { mapCode: "map-3", secretSeed, mostZombies: 60 },
    {
      // One input each tick.
      nextInput: (id) => {
        if (answered.delete(id)) return undefined;
        answered.add(id);
        return nextInput(match, id);
      },
      whereSeenBy: (_id, { x, y }) => ({ x, y }),
    },
  );
  return match;
}

/** Joins, and starts the match if they are the first. */
function play(match: Match, id: string): PlayerState {
  match.join(id, id);
  match.start(id);
  const player = match.state.players.get(id);
  if (!player) throw new Error("They never got in");
  return player;
}

/** Out in the open, where no door keeps the zombies away. */
function playOutside(match: Match, id: string): PlayerState {
  return play(match, id).assign(townSquare(match.map));
}

/** Stands still, and shoots at the nearest zombie. */
function defend(match: Match, id: string): PlayerInput {
  const self = match.state.players.get(id);
  if (!self) return still;
  const [nearest] = [...match.state.zombies.values()]
    .filter(({ condition }) => condition === Condition.Up)
    .map(({ x, y }) => ({ x, y, distance: Math.hypot(x - self.x, y - self.y) }))
    .sort((a, b) => a.distance - b.distance);
  if (!nearest) return still;
  const aim = Math.atan2(nearest.y - self.y, nearest.x - self.x);
  return { ...still, aim, use: nearest.distance < 200 };
}

test("someone who shoots back outlives someone who doesn't", () => {
  const secondsAlive = (nextInput: (match: Match, id: string) => PlayerInput): number => {
    const match = startMatch(nextInput);
    const player = playOutside(match, "someone");
    let ticks = 0;
    while (player.condition === Condition.Up && ticks < 30 * 60) {
      match.step();
      ticks++;
    }
    return ticks / 30;
  };
  expect(secondsAlive(() => still)).toBeLessThan(40);
  expect(secondsAlive(defend)).toBe(60);
});

test("a zombie takes as many shots as its health needs", () => {
  const match = startMatch(defend);
  const player = playOutside(match, "someone");
  const isAnyDead = (): boolean =>
    [...match.state.zombies.values()].some(({ condition }) => condition === Condition.Dead);
  while (!isAnyDead()) match.step();
  const [dead] = [...match.state.zombies.values()].filter(
    ({ condition }) => condition === Condition.Dead,
  );
  if (!dead) throw new Error("No zombie died");
  expect(dead.hits).toBe(Math.ceil(zombieKinds[dead.kind].health / gunDamage[Item.Pistol]));
  expect(player.shots).toBeGreaterThanOrEqual(dead.hits);
});

test("the same inputs always play out the same way, including dying and coming back", () => {
  const playOut = (): number[] => {
    const random = createRandom(3);
    const direction = (): number => Math.floor(random() * 3) - 1;
    const match = startMatch(() => ({
      ...still,
      moveX: direction(),
      moveY: direction(),
      dash: random() < 0.02,
      use: random() < 0.1,
      slot: Math.floor(random() * 5),
      pickUp: random() < 0.1,
      drop: random() < 0.02,
    }));
    const players = ["one", "two", "three"].map((id) => play(match, id));
    const history: number[] = [];
    let returned = 0;
    let wasDead = false;
    for (let tick = 0; tick < 30 * 60; tick++) {
      match.step();
      for (const { x, y, health } of players) history.push(x, y, health);
      for (const { x, y, hits } of match.state.zombies.values()) history.push(x, y, hits);
      const isDead = players[0]?.condition === Condition.Dead;
      if (wasDead && !isDead) returned++;
      wasDead = isDead;
    }
    expect(returned).toBeGreaterThan(0);
    return history;
  };
  expect(playOut()).toEqual(playOut());
});

test("people come and go", () => {
  const match = startMatch(() => still);
  expect([match.isEmpty, match.hasHadPlayers]).toEqual([true, false]);
  match.join("one", "One");
  match.step();
  // Nothing happens until the start, not even zombies.
  expect([match.isEmpty, match.hasHadPlayers, match.state.players.size]).toEqual([false, true, 0]);
  expect(match.takeTally("one")).toBeUndefined();
  match.start("one");
  expect(match.state.players.get("one")?.health).toBe(tuning.player.mostHealth);
  match.leave("one");
  expect([match.isEmpty, match.hasHadPlayers, match.state.players.size]).toEqual([true, true, 0]);
});

test("each squad starts together in a base of its own, even those who join late", () => {
  const match = startMatch(() => still);
  const everyone = ["ann", "bob", "cat", "dan"].map((id) => play(match, id));
  expect([...match.state.roster.values()].map(({ squad }) => squad)).toEqual([0, 0, 0, 1]);
  const homes = everyone.map(({ home }) => home);
  expect(new Set(homes.slice(0, 3)).size).toBe(1);
  expect(homes[3]).not.toBe(homes[0]);
  for (const { home, x, y } of everyone) {
    const { tileSize } = tuning.world;
    const base = match.map.buildings[home];
    if (!base) throw new Error("They have no base");
    expect(contains(base, Math.floor(x / tileSize), Math.floor(y / tileSize))).toBe(true);
  }
});

test("bullets hurt enemies and friends alike, but not the moment they arrive", () => {
  const match = startMatch((_match, id) => ({ ...still, aim: Math.PI, use: id === "ann" }));
  const [ann, bob] = [playOutside(match, "ann"), playOutside(match, "bob")];
  bob.x -= 40;
  match.step();
  expect(ann.shots).toBe(1);
  expect(bob.health).toBe(tuning.player.mostHealth);

  while (bob.hits === 0) match.step();
  const eachShot = Math.round(gunDamage[Item.Pistol] * damageShareToPeople);
  expect(bob.health).toBe(tuning.player.mostHealth - eachShot);
  // Unlike bites, every shot counts.
  const { shots } = ann;
  while (ann.shots < shots + 3) match.step();
  expect(bob.health).toBe(tuning.player.mostHealth - eachShot * 4);
  expect(ann.health).toBe(tuning.player.mostHealth);

  while (bob.condition === Condition.Up) match.step();
  expect(match.takeTally("bob")?.deaths).toBe(1);
  expect(match.takeTally("ann")?.kills).toBe(0);
});

test("what someone carried stays behind when they leave", () => {
  const match = startMatch(() => still);
  const player = play(match, "one");
  const before = match.state.groundItems.size;
  player.bag[1] = Item.Rifle;
  match.leave("one");
  expect(match.state.groundItems.size).toBe(before + 1);
});

test("someone's bag lands where they die, once", () => {
  const match = startMatch(() => still);
  const player = playOutside(match, "one");
  const rifles = (): number =>
    [...match.state.groundItems.values()].filter(({ item }) => item === Item.Rifle).length;
  const before = rifles();
  player.bag[1] = Item.Rifle;
  while (player.condition === Condition.Up) match.step();
  expect(rifles()).toBe(before + 1);
  expect([...player.bag].every((item) => item === Item.Nothing)).toBe(true);
  for (let tick = 0; tick < 60; tick++) match.step();
  expect(rifles()).toBe(before + 1);
});

test("kills, deaths and time alive are counted, and handed over once", () => {
  const match = startMatch(defend);
  const player = playOutside(match, "one");
  let deadZombies = 0;
  while (deadZombies === 0) {
    match.step();
    deadZombies = [...match.state.zombies.values()].filter(
      ({ condition }) => condition === Condition.Dead,
    ).length;
  }
  const tally = match.takeTally("one");
  expect(tally).toMatchObject({ kills: deadZombies, deaths: 0 });
  expect(tally?.ticksAlive).toBeGreaterThan(30);
  expect(match.takeTally("one")).toEqual({ kills: 0, deaths: 0, ticksAlive: 0 });
  expect(player.condition).toBe(Condition.Up);
});

test("a shot door is damaged, and whoever repairs it can't fight", () => {
  const inputs = { shooter: still, friend: still };
  const match = startMatch((_match, id) => (id === "ann" ? inputs.friend : inputs.shooter));
  const ann = play(match, "ann");
  const { tileSize } = tuning.world;
  const base = match.map.buildings[ann.home];
  const area = match.map.doors.find(
    ({ building, y }) => building === ann.home && base && y === base.y + base.height - 1,
  );
  // Every base has two doors, but not always one at the bottom. This one does.
  if (!area) throw new Error("There is no door at the bottom");
  const door = match.state.doors.get(doorId(match.map.doors.indexOf(area)));
  if (!door) throw new Error("Nobody knows about the door");
  const x = (area.x + area.width / 2) * tileSize;
  const bottom = (area.y + 1) * tileSize;
  for (const id of ["bob", "cat"]) play(match, id);
  const enemy = play(match, "dan").assign({ x, y: bottom + 60 });
  ann.assign({ x, y: bottom - tileSize - 50 });
  // Too far away for the door to open.
  inputs.shooter = { ...still, aim: -Math.PI / 2, use: true };
  while (enemy.shots < 12) match.step();
  expect(door.isOpen).toBe(false);
  const damaged = door.health;
  expect(damaged).toBeLessThan(100);

  inputs.shooter = still;
  inputs.friend = { ...still, repair: true, use: true };
  for (let tick = 0; tick < 60; tick++) match.step();
  expect(door.health).toBeGreaterThan(damaged);
  expect(ann.shots).toBe(0);
});
