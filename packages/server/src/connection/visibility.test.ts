import {
  Condition,
  canSee,
  createRandom,
  doorId,
  type GameMap,
  Item,
  isBlocked,
  NOBODY,
  packTiles,
  stanceAt,
  tuning,
  ZombieKind,
} from "@deadseed/shared";
import { Ask, GroundItemState, type PlayerState, ZombieState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { fairness } from "../game/tuning.ts";
import { generateMap } from "../game/world/generateMap.ts";
import { townSquare } from "../game/world/places.ts";
import { asBytes, framesFor, hostMatches, startMatch, TICK_MS, wait } from "./testing.ts";

hostMatches();

function asSmallBytes(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeFloatLE(value);
  return bytes;
}

/** Puts someone in the open, looking left at someone else. */
function faceToFace(map: GameMap, watcher: PlayerState, other: PlayerState): void {
  const { x, y } = townSquare(map);
  watcher.assign({ x, y, aim: Math.PI });
  other.assign({ x: x - 100, y });
}

test("a hidden player never appears in the messages sent to someone else's browser", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  const [viewer, target] = [match.player(watcher), match.player(other)];
  const otherId = match.idOf(other);
  const random = createRandom(7);
  let hidden = 0;
  let hiddenByWallOnly = 0;
  let shown = 0;

  for (let scene = 0; scene < 140; scene++) {
    const centre = { x: 400 + random() * 1700, y: 400 + random() * 1700 };
    const near = (): { x: number; y: number } => ({
      x: centre.x + (random() - 0.5) * 400,
      y: centre.y + (random() - 0.5) * 400,
    });
    const [from, to] = [near(), near()];
    const aim = (random() - 0.5) * Math.PI * 2;
    if (
      stanceAt(match.map, from) === "swimming" ||
      isBlocked(match.map, from.x, from.y) ||
      isBlocked(match.map, to.x, to.y)
    )
      continue;

    const since = performance.now();
    viewer.assign({ ...from, aim });
    target.assign(to);
    const couldSee = canSee({ ...from, aim }, to, match.map, fairness.earlySend);
    await wait(TICK_MS * 3);

    const received = framesFor(watcher, since);
    const wasSent = received.some(
      (bytes) =>
        bytes.includes(asBytes(to.x)) || bytes.includes(asBytes(to.y)) || bytes.includes(otherId),
    );
    const isVisible = canSee({ ...from, aim }, to, match.map, fairness.earlySend);
    // Their doors have just opened or shut, so there was a moment of each.
    if (isVisible !== couldSee) continue;
    expect(wasSent, `scene ${scene}`).toBe(isVisible);
    expect(watcher.state.players.has(match.idOf(other)), `scene ${scene}`).toBe(isVisible);

    if (isVisible) shown++;
    else {
      hidden++;
      const facingThem = Math.atan2(to.y - from.y, to.x - from.x);
      if (!canSee({ ...from, aim: facingThem }, to, match.map)) hiddenByWallOnly++;
    }
  }
  console.log({ shown, hidden, hiddenByWallOnly });
  expect(shown).toBeGreaterThan(10);
  expect(hidden).toBeGreaterThan(20);
  expect(hiddenByWallOnly).toBeGreaterThan(10);
}, 30_000);

test("browsers are sent the finished map once, and never the code that made it", async () => {
  const match = await startMatch("a-secret-map-code");
  await wait(TICK_MS * 3);
  const first = await match.join();
  await wait(100);
  const second = await match.join();
  await wait(100);
  match.player(first).x += 5;
  await wait(100);
  // Every door is shut on it, whoever has opened one since.
  const tiles = packTiles(generateMap("a-secret-map-code").tiles);
  for (const client of [first, second]) {
    expect(client.state.map.tiles).toBe(tiles);
    const { buildings, furniture } = client.state.map;
    expect(buildings.map(({ kind, x, y }) => ({ kind, x, y }))).toEqual(
      match.map.buildings.map(({ kind, x, y }) => ({ kind, x, y })),
    );
    expect(furniture).toHaveLength(match.map.furniture.length);
    const received = framesFor(client, 0);
    expect(received.filter((bytes) => bytes.includes(tiles))).toHaveLength(1);
    expect(received.some((bytes) => bytes.includes("a-secret-map-code"))).toBe(false);
  }
});

test("everyone is told who is in the match, but nothing about where they are", async () => {
  const match = await startMatch("map-3");
  const watcher = await match.joinAs("ann", "Ann");
  // Enough to fill the first squad, so that Bob is in another base.
  const friends = [await match.join(), await match.join()];
  const other = await match.joinAs("bob", "Bob");
  await wait(100);
  expect(watcher.state.players.has(match.idOf(other))).toBe(false);
  const { x } = match.player(other);
  expect(watcher.state.roster.get(match.idOf(other))).toMatchObject({ name: "Bob", squad: 1 });
  expect(watcher.state.roster.get(match.idOf(other))?.sessionId).toBeUndefined();
  await other.leave();
  await wait(100);
  expect(watcher.state.roster.size).toBe(1 + friends.length);
  const received = framesFor(watcher, 0);
  expect(received.some((bytes) => bytes.includes(asBytes(match.player(watcher).x)))).toBe(true);
  expect(received.some((bytes) => bytes.includes(asBytes(x)))).toBe(false);
});

test("nobody is told another player's dash is ready", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  faceToFace(match.map, match.player(watcher), match.player(other));
  await wait(100);
  const seen = watcher.state.players.get(match.idOf(other));
  expect(seen?.x).toBe(match.player(other).x);
  expect(seen?.dashCooldownTicks).toBeUndefined();
  expect(watcher.state.players.get(match.idOf(watcher))?.dashCooldownTicks).toBe(0);
});

test("rejoining doesn't reveal where someone went in the meantime", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  watcher.reconnection.minUptime = 0;
  await wait(100);
  const target = match.player(other);
  faceToFace(match.map, match.player(watcher), match.player(other));
  await wait(100);
  expect(watcher.state.players.has(match.idOf(other))).toBe(true);

  const rejoined = new Promise<void>((resolve) => watcher.onReconnect(() => resolve()));
  match.room.clients.find(({ sessionId }) => sessionId === watcher.sessionId)?.leave(4010);
  await wait(50);
  const since = performance.now();
  match.player(watcher).aim = 0;
  target.x -= 11.125;
  await rejoined;
  await wait(150);
  const received = framesFor(watcher, since);
  expect(received.some((bytes) => bytes.includes(asBytes(match.player(watcher).x)))).toBe(true);
  expect(received.some((bytes) => bytes.includes(asBytes(target.x)))).toBe(false);
  expect(watcher.state.players.has(match.idOf(other))).toBe(false);
}, 10_000);

test("a hidden zombie never appears in the messages sent to a browser", async () => {
  const match = await startMatch("map-3");
  const watcher = await match.join();
  await wait(100);
  const viewer = match.player(watcher);
  viewer.assign(townSquare(match.map));
  const { x, y } = viewer;
  const zombie = new ZombieState().assign({
    x: x + 200,
    y,
    aim: 0,
    kind: ZombieKind.Walker,
    condition: Condition.Up,
    hits: 0,
  });
  viewer.aim = Math.PI;
  await wait(100);
  match.room.state.zombies.set("a-zombie-id", zombie);

  let since = performance.now();
  const wasSent = (): boolean =>
    framesFor(watcher, since).some(
      (bytes) => bytes.includes(asSmallBytes(zombie.x)) || bytes.includes("a-zombie-id"),
    );
  for (let step = 0; step < 5; step++) {
    zombie.x += 1.37;
    await wait(TICK_MS * 2);
    expect(wasSent()).toBe(false);
  }
  viewer.aim = 0;
  await wait(100);
  expect(wasSent()).toBe(true);
  expect(watcher.state.zombies.size).toBe(1);

  viewer.aim = Math.PI;
  await wait(100);
  since = performance.now();
  zombie.x += 1.37;
  zombie.condition = Condition.Dead;
  await wait(100);
  expect(wasSent()).toBe(false);
  expect(watcher.state.zombies.size).toBe(0);
});

test("a hidden item never appears in the messages sent to a browser", async () => {
  const match = await startMatch("map-3");
  const watcher = await match.join();
  await wait(100);
  const viewer = match.player(watcher);
  viewer.assign(townSquare(match.map));
  const item = new GroundItemState().assign({
    x: viewer.x + 200.5,
    y: viewer.y,
    item: Item.Rifle,
    count: 1,
  });
  viewer.aim = Math.PI;
  await wait(100);
  match.room.state.groundItems.set("an-item-id", item);
  const wasSent = (): boolean =>
    framesFor(watcher, 0).some(
      (bytes) => bytes.includes(asSmallBytes(item.x)) || bytes.includes("an-item-id"),
    );
  await wait(150);
  expect(wasSent()).toBe(false);
  viewer.aim = 0;
  await wait(100);
  expect(wasSent()).toBe(true);
  expect(watcher.state.groundItems.get("an-item-id")?.item).toBe(Item.Rifle);
});

test("only you are told your health", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  faceToFace(match.map, match.player(watcher), match.player(other));
  await wait(100);
  expect(watcher.state.players.get(match.idOf(watcher))?.health).toBe(100);
  expect(watcher.state.players.get(match.idOf(other))?.condition).toBe(Condition.Up);
  expect(watcher.state.players.get(match.idOf(other))?.health).toBeUndefined();
});

test("only you are told what is in your bag, and others only what you are holding", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  const target = match.player(other);
  target.bag[1] = Item.Medkit;
  target.heavyGained = 40;
  faceToFace(match.map, match.player(watcher), match.player(other));
  await wait(150);
  const seen = watcher.state.players.get(match.idOf(other));
  expect(seen?.holding).toBe(Item.Pistol);
  expect(seen?.bag?.length ?? 0).toBe(0);
  expect(seen?.heavyGained).toBeUndefined();
  const own = other.state.players.get(match.idOf(other));
  expect([...(own?.bag ?? [])].slice(0, 2)).toEqual([Item.Pistol, Item.Medkit]);
  expect(own?.heavyGained).toBe(40);
});

test("you are told about your own base's doors, and others' only while you see them", async () => {
  const match = await startMatch("map-3");
  const watcher = await match.join();
  await wait(100);
  const player = match.player(watcher);
  const { x, y, aim: startAim } = player;
  const start = { x, y, aim: startAim };
  const { doors } = match.map;
  const base = [...watcher.state.bases].find(({ holder }) => holder === 0);
  if (!base) throw new Error("They have no base");
  const doorsOf = (home: number): string[] =>
    doors.flatMap(({ building }, index) => (building === home ? [doorId(index)] : []));
  const known = (): string[] => [...watcher.state.doors.keys()].sort();
  expect(known()).toEqual(doorsOf(base.building));
  expect(known()).toHaveLength(2);

  const theirs = doors.findIndex(({ building }) => building !== base.building);
  const [door, state] = [doors[theirs], match.room.state.doors.get(doorId(theirs))];
  if (!door || !state) throw new Error("There is no other base");
  state.health = 50;
  await wait(100);
  expect(watcher.state.doors.has(doorId(theirs))).toBe(false);

  const { tileSize } = tuning.world;
  const isAcross = door.width > door.height;
  const middle = {
    x: (door.x + door.width / 2) * tileSize,
    y: (door.y + door.height / 2) * tileSize,
  };
  const outside = [-80, 80]
    .map((away) =>
      isAcross ? { x: middle.x, y: middle.y + away } : { x: middle.x + away, y: middle.y },
    )
    .find(({ x, y }) => !isBlocked(match.map, x, y));
  if (!outside) throw new Error("There is nowhere to stand by the door");
  const aim = Math.atan2(middle.y - outside.y, middle.x - outside.x);
  player.assign({ ...outside, aim });
  await wait(100);
  expect(watcher.state.doors.get(doorId(theirs))?.health).toBe(50);
  player.assign(start);
  await wait(100);
  expect(known()).toEqual(doorsOf(base.building));
});

test("only the squad whose base a wave is after is told about it", async () => {
  const match = await startMatch("map-3");
  const [ann, bob] = [await match.wait("ann"), await match.wait("bob")];
  bob.send(Ask.ChangeSquad, 1);
  await wait(50);
  ann.send(Ask.Start);
  await wait(150);
  const { bases, wave } = match.room.state;
  const base = bases.find(({ holder }) => holder === 0);
  if (!base) throw new Error("The first squad has no base");
  const told = () => [ann, bob].map(({ state }) => state.wave.secondsLeft);
  expect(told()).toEqual([undefined, undefined]);

  wave.assign({ building: base.building, secondsLeft: 20 });
  await wait(100);
  expect(told()).toEqual([20, undefined]);
  wave.secondsLeft = 19;
  await wait(100);
  expect(told()).toEqual([19, undefined]);
  // It changes hands, so now it is someone else's problem.
  base.holder = 1;
  await wait(100);
  expect(told()).toEqual([undefined, 19]);
  base.holder = 0;
  await wait(100);
  expect(told()).toEqual([19, undefined]);
  wave.assign({ building: NOBODY, secondsLeft: 0 });
  await wait(100);
  expect(told()).toEqual([undefined, undefined]);
});

test("a wave that ends while you are disconnected is gone when you come back", async () => {
  const match = await startMatch("map-3");
  const client = await match.join();
  client.reconnection.minUptime = 0;
  const { bases, wave } = match.room.state;
  const own = bases.find(({ holder }) => holder === match.member(client).squad);
  if (!own) throw new Error("They have no base");
  wave.assign({ building: own.building, secondsLeft: 5 });
  await wait(100);
  expect(client.state.wave.building).toBe(own.building);

  const rejoined = new Promise<void>((resolve) => client.onReconnect(() => resolve()));
  match.room.clients[0]?.leave(4010);
  wave.assign({ building: NOBODY, secondsLeft: 0 });
  await rejoined;
  await wait(100);
  expect(client.state.wave.building).not.toBe(own.building);
}, 10_000);
