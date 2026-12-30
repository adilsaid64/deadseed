import { Condition, createRandom, Item, type PlayerInput, tuning } from "@deadseed/shared";
import { expect, test } from "vitest";
import { Match } from "./Match.ts";
import { still } from "./testing.ts";
import { gunDamage, zombieKinds } from "./tuning.ts";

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
  const secondsAlive = (play: (match: Match, id: string) => PlayerInput): number => {
    const match = startMatch(play);
    const player = match.join("someone");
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
  const player = match.join("someone");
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
  const play = (): number[] => {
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
    const players = ["one", "two", "three"].map((id) => match.join(id));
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
  expect(play()).toEqual(play());
});

test("people come and go", () => {
  const match = startMatch(() => still);
  expect([match.isEmpty, match.hasStarted]).toEqual([true, false]);
  expect(match.join("one").health).toBe(tuning.player.mostHealth);
  expect([match.isEmpty, match.hasStarted, match.state.playerCount]).toEqual([false, true, 1]);
  match.leave("one");
  expect([match.isEmpty, match.hasStarted, match.state.playerCount]).toEqual([true, true, 0]);
});

test("what someone carried stays behind when they leave", () => {
  const match = startMatch(() => still);
  const player = match.join("one");
  const before = match.state.groundItems.size;
  player.bag[1] = Item.Rifle;
  match.leave("one");
  expect(match.state.groundItems.size).toBe(before + 1);
});

test("someone's bag lands where they die, once", () => {
  const match = startMatch(() => still);
  const player = match.join("one");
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
  const player = match.join("one");
  let deadZombies = 0;
  while (deadZombies === 0) {
    match.step();
    deadZombies = [...match.state.zombies.values()].filter(
      ({ condition }) => condition === Condition.Dead,
    ).length;
  }
  const { kills, deaths, ticksAlive } = match.takeTally("one");
  expect([kills, deaths]).toEqual([deadZombies, 0]);
  expect(ticksAlive).toBeGreaterThan(30);
  expect(match.takeTally("one")).toEqual({ kills: 0, deaths: 0, ticksAlive: 0 });
  expect(player.condition).toBe(Condition.Up);
});
