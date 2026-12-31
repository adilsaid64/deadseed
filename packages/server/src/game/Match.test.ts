import {
  Condition,
  contains,
  createRandom,
  doorId,
  Item,
  isInBuilding,
  NOBODY,
  Phase,
  type PlayerInput,
  TICKS_PER_SECOND,
  tuning,
} from "@deadseed/shared";
import type { PlayerState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Match } from "./Match.ts";
import { still } from "./testing.ts";
import { conquest, damageShareToPeople, gunDamage, survival, zombieKinds } from "./tuning.ts";
import { townSquare } from "./world/places.ts";

/** A match with no network. Everyone sees zombies exactly where they are. */
function startMatch(
  nextInput: (match: Match, id: string) => PlayerInput,
  {
    mapCode = "map-3",
    mostZombies = 60,
    hasNests = false,
    hasWaves = false,
    secondsLong = 600,
  } = {},
): Match {
  const answered = new Set<string>();
  const match: Match = new Match(
    { mapCode, secretSeed: 1, mostZombies, hasNests, hasWaves, secondsLong },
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

/** The first building that someone's squad holds. */
function baseOf(match: Match, id: string): number {
  const squad = match.state.roster.get(id)?.squad;
  const base = match.state.bases.find(({ holder }) => holder === squad);
  if (!base) throw new Error("They have no base");
  return base.building;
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
  const ids = ["ann", "bob", "cat", "dan"];
  const everyone = ids.map((id) => play(match, id));
  expect([...match.state.roster.values()].map(({ squad }) => squad)).toEqual([0, 0, 0, 1]);
  const homes = ids.map((id) => baseOf(match, id));
  expect(new Set(homes.slice(0, 3)).size).toBe(1);
  expect(homes[3]).not.toBe(homes[0]);
  everyone.forEach(({ x, y }, index) => {
    const { tileSize } = tuning.world;
    const base = match.map.buildings[homes[index] ?? -1];
    if (!base) throw new Error("They have no base");
    expect(contains(base, Math.floor(x / tileSize), Math.floor(y / tileSize))).toBe(true);
  });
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
  const match = startMatch((_match, id) => (id === "ann" ? inputs.friend : inputs.shooter), {
    mapCode: "map-4",
  });
  const ann = play(match, "ann");
  const { tileSize } = tuning.world;
  const home = baseOf(match, "ann");
  const base = match.map.buildings[home];
  const area = match.map.doors.find(
    ({ building, y }) => building === home && base && y === base.y + base.height - 1,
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

const isUp = (player: PlayerState | undefined): boolean => player?.condition === Condition.Up;

/** Plays four people, one in each of two squads and two more of the first. Returns the last. */
function playTwoSquads(match: Match): PlayerState {
  for (const id of ["ann", "bob", "cat"]) play(match, id);
  return play(match, "dan");
}

test("only killing an enemy earns points for it", () => {
  const aimLeft = { ...still, aim: Math.PI, use: true };
  const match = startMatch((_match, id) => (id === "ann" ? aimLeft : still), { mostZombies: 0 });
  const enemy = playTwoSquads(match);
  const [ann, friend] = [match.state.players.get("ann"), match.state.players.get("bob")];
  const { x, y } = townSquare(match.map);
  const pointsAfterKilling = (victim: PlayerState | undefined): number | undefined => {
    ann?.assign({ x, y, condition: Condition.Up });
    victim?.assign({ x: x - 60, y });
    while (isUp(victim)) match.step();
    return match.state.squads[0]?.points;
  };
  expect(pointsAfterKilling(friend)).toBe(0);
  expect(pointsAfterKilling(enemy)).toBe(conquest.pointsPerKill);
});

test("without a base to come back to, people return at the edge of the map, but later", () => {
  const aimLeft = { ...still, aim: Math.PI, use: true };
  const match = startMatch((_match, id) => (id === "ann" ? aimLeft : still), { mostZombies: 0 });
  const player = playTwoSquads(match);
  const { x, y } = townSquare(match.map);
  const base = match.state.bases.find(({ holder }) => holder === 1);
  if (!base) throw new Error("They have no base");
  const returnsAfter = (): number => {
    match.state.players.get("ann")?.assign({ x, y });
    player.assign({ x: x - 60, y });
    while (isUp(player)) match.step();
    let ticks = 0;
    while (!isUp(player)) {
      match.step();
      ticks++;
    }
    return ticks;
  };
  const isHome = (): boolean => {
    const building = match.map.buildings[base.building];
    return building !== undefined && isInBuilding(match.map, building, player);
  };
  expect(returnsAfter()).toBeLessThanOrEqual(survival.ticksDead + 1);
  expect(isHome()).toBe(true);
  base.holder = 0;
  expect(returnsAfter()).toBeGreaterThanOrEqual(survival.ticksDeadWithoutBase - 1);
  expect(isHome()).toBe(false);
});

test("a match starts by itself if the host never does, but not while nobody is there", () => {
  const match = startMatch(() => still, { mostZombies: 0 });
  const wait = (seconds: number): void => {
    for (let tick = 0; tick < seconds * TICKS_PER_SECOND; tick++) match.step();
  };
  wait(conquest.longestWaitSeconds * 2);
  match.join("ann", "Ann");
  wait(20);
  expect(match.state).toMatchObject({ phase: Phase.Waiting, startsIn: 40 });
  // Whoever comes later doesn't put it off.
  match.join("bob", "Bob");
  wait(40);
  expect(match.state.phase).toBe(Phase.Playing);
  expect([...match.state.players.keys()]).toEqual(["ann", "bob"]);
});

test("a match is worth joining until it is nearly over", () => {
  const match = startMatch(() => still, { mostZombies: 0, secondsLong: 121 });
  expect(match.isWorthJoining).toBe(true);
  play(match, "ann");
  for (let tick = 0; tick < TICKS_PER_SECOND; tick++) match.step();
  expect(match.isWorthJoining).toBe(true);
  for (let tick = 0; tick < TICKS_PER_SECOND; tick++) match.step();
  expect(match.isWorthJoining).toBe(false);
});

test("when time runs out everything stops, and nothing that happens later changes it", () => {
  const match = startMatch(() => still, { mostZombies: 0, secondsLong: 2 });
  const player = playTwoSquads(match);
  const spare = match.state.bases.find(({ holder }) => holder === NOBODY);
  if (!spare) throw new Error("Every base is taken");
  spare.holder = 1;
  for (let tick = 0; tick < 59; tick++) match.step();
  expect(match.isOver).toBe(false);
  match.step();
  expect(match.state).toMatchObject({ phase: Phase.Over, secondsLeft: 0, winner: 1 });
  expect(match.state.squads.map(({ points }) => points)).toEqual([0, 2, 0, 0]);

  const { ticksAlive } = match.takeTally("dan") ?? {};
  expect(ticksAlive).toBe(60);
  match.step();
  match.leave("dan");
  expect(player.condition).toBe(Condition.Up);
  expect(spare.holder).toBe(1);
});

test("zombies nest in every base that nobody holds, but never in one that someone does", () => {
  const match = startMatch(() => still, { mostZombies: 0, hasNests: true });
  playTwoSquads(match);
  match.step();
  const infested = (): boolean[] => [...match.state.bases].map(({ zombies }) => zombies > 0);
  const empty = (): boolean[] => [...match.state.bases].map(({ holder }) => holder === NOBODY);
  expect(empty().filter(Boolean)).toHaveLength(2);
  expect(infested()).toEqual(empty());

  // A squad that joins late gets a base of its own, and one that leaves gives theirs up.
  for (const id of ["eve", "fay", "gus"]) play(match, id);
  match.step();
  expect(empty().filter(Boolean)).toHaveLength(1);
  expect(infested()).toEqual(empty());
  for (const id of ["ann", "bob", "cat"]) match.leave(id);
  match.step();
  expect(empty().filter(Boolean)).toHaveLength(2);
  expect(infested()).toEqual(empty());
});

test("your score is what your squad has earned since you came", () => {
  const match = startMatch(() => still, { mostZombies: 0 });
  play(match, "ann");
  const [squad] = match.state.squads;
  if (!squad) throw new Error("There are no squads");
  squad.points = 50;
  play(match, "bob");
  squad.points = 60;
  expect(match.scoreOf("ann")).toBe(60);
  expect(match.scoreOf("bob")).toBe(10);
  expect(match.scoreOf("cat")).toBeUndefined();
});

test("a base that nobody defends is lost to a wave, and becomes a nest", () => {
  const match = startMatch(() => still, { mostZombies: 0, hasNests: true, hasWaves: true });
  const player = play(match, "ann");
  const home = match.state.bases.find(({ holder }) => holder === 0);
  if (!home) throw new Error("They have no base");
  // Far from everything, and never hurt.
  player.assign({ x: 20, y: 20 });
  let seconds = 0;
  while (home.holder === 0 && seconds < 400) {
    for (let tick = 0; tick < 30; tick++) match.step();
    seconds++;
  }
  expect(home.holder).toBe(NOBODY);
  expect(seconds).toBeGreaterThan(110);
  match.step();
  expect(home.zombies).toBeGreaterThan(0);
  expect(match.state.wave.building).toBe(NOBODY);
});
