// First, so it is in place before the Colyseus client loads.
import "./recordFrames.ts";

import { matchMaker, Server } from "@colyseus/core";
import { Client, type Room as ClientRoom, Predict } from "@colyseus/sdk";
import { WebSocketTransport } from "@colyseus/ws-transport";
import {
  Condition,
  canSee,
  createRandom,
  type GameMap,
  Item,
  isBlocked,
  packTiles,
  stanceAt,
  TICKS_PER_SECOND,
  tuning,
  ZombieKind,
} from "@deadseed/shared";
import {
  GroundItemState,
  InputState,
  type MatchState,
  type PlayerState,
  ZombieState,
} from "@deadseed/shared/messages";
import { afterAll, beforeAll, expect, test } from "vitest";
import { fairness } from "../game/tuning.ts";
import { generateMap } from "../game/world/generateMap.ts";
import { type MatchOptions, MatchRoom } from "./MatchRoom.ts";
import { frames } from "./recordFrames.ts";
import { signTicket, TicketCheck } from "./ticket.ts";

const SECRET = "a secret only the lobby and the match know";
const PORT = 28_761;
const TICK_MS = 1000 / TICKS_PER_SECOND;

const server = new Server({
  transport: new WebSocketTransport(),
  greet: false,
  gracefullyShutdown: false,
});

beforeAll(async () => {
  MatchRoom.tickets = new TicketCheck(SECRET);
  server.define("match", MatchRoom);
  await server.listen(PORT);
});

afterAll(() => server.gracefullyShutdown(false));

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

interface Match {
  readonly room: MatchRoom;
  readonly map: GameMap;
  join(ticket?: string): Promise<ClientRoom<unknown, MatchState>>;
  player(client: ClientRoom<unknown, MatchState>): PlayerState;
}

async function startMatch(mapCode: string, mostZombies = 0): Promise<Match> {
  const options: MatchOptions = { mapCode, secretSeed: 1, mostZombies, onOver: () => {} };
  const { roomId } = await matchMaker.createRoom("match", options);
  const room = matchMaker.getLocalRoomById(roomId) as unknown as MatchRoom;
  return {
    room,
    map: generateMap(mapCode),
    join: (ticket = signTicket(SECRET)) =>
      new Client(`http://localhost:${PORT}`).joinById(roomId, { ticket }),
    player(client) {
      const player = room.state.players.get(client.sessionId);
      if (!player) throw new Error("That player isn't in the match");
      return player;
    },
  };
}

function framesFor(client: ClientRoom<unknown, MatchState>, since: number): Buffer[] {
  return frames
    .filter(({ url, at }) => url.includes(client.sessionId) && at >= since)
    .map(({ bytes }) => bytes);
}

function asBytes(value: number): Buffer {
  const bytes = Buffer.alloc(8);
  bytes.writeDoubleLE(value);
  return bytes;
}

test("a hidden player never appears in the messages sent to someone else's browser", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  const [viewer, target] = [match.player(watcher), match.player(other)];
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
    await wait(TICK_MS * 3);

    const received = framesFor(watcher, since);
    const wasSent = received.some(
      (bytes) =>
        bytes.includes(asBytes(to.x)) ||
        bytes.includes(asBytes(to.y)) ||
        bytes.includes(other.sessionId),
    );
    const isVisible = canSee({ ...from, aim }, to, match.map, fairness.earlySend);
    expect(wasSent, `scene ${scene}`).toBe(isVisible);
    expect(watcher.state.players.has(other.sessionId), `scene ${scene}`).toBe(isVisible);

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
  const tiles = packTiles(match.map.tiles);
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

test("a full match has 12 different coats, and a leaver's coat is given out again", async () => {
  const match = await startMatch("map-3");
  const clients = await Promise.all(Array.from({ length: 12 }, () => match.join()));
  const coats = (): number[] =>
    [...match.room.state.players.values()].map(({ coat }) => coat).sort((a, b) => a - b);
  const all = Array.from({ length: 12 }, (_, coat) => coat);
  expect(coats()).toEqual(all);
  await clients[4]?.leave();
  await wait(100);
  expect(coats()).toHaveLength(11);
  await match.join();
  expect(coats()).toEqual(all);
});

test("a hidden player leaving isn't announced, apart from the number of players", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  expect(watcher.state.players.has(other.sessionId)).toBe(false);
  const { sessionId } = other;
  await other.leave();
  await wait(150);
  expect(watcher.state.playerCount).toBe(1);
  expect(framesFor(watcher, 0).some((bytes) => bytes.includes(watcher.sessionId))).toBe(true);
  expect(framesFor(watcher, 0).some((bytes) => bytes.includes(sessionId))).toBe(false);
});

test("nobody is told another player's dash is ready", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  match.player(watcher).aim = Math.PI;
  await wait(100);
  const seen = watcher.state.players.get(other.sessionId);
  expect(seen?.x).toBe(match.player(other).x);
  expect(seen?.dashCooldownTicks).toBeUndefined();
  expect(watcher.state.players.get(watcher.sessionId)?.dashCooldownTicks).toBe(0);
});

test("flooding or faking inputs never makes a player faster", async () => {
  const match = await startMatch("map-3");
  const [honest, flooder, faker] = [await match.join(), await match.join(), await match.join()];
  await wait(100);
  const clients = [honest, flooder, faker];
  const senders = clients.map((client) => client.input({ type: InputState }));
  const perTick = [1, 4, 1];
  const travelled = [0, 0, 0];
  const last = clients.map((client) => ({ x: match.player(client).x, y: match.player(client).y }));

  const startedAt = performance.now();
  let sent = 0;
  while (performance.now() - startedAt < 2000) {
    const due = Math.floor((performance.now() - startedAt) / TICK_MS);
    for (; sent < due; sent++) {
      senders.forEach((sender, index) => {
        sender.data.moveX = (Math.floor(sent / 15) % 2 === 0 ? 1 : -1) * (index === 2 ? 127 : 1);
        sender.data.aim = index === 2 ? Number.NaN : 0;
        for (let copy = 0; copy < (perTick[index] ?? 1); copy++) sender.send();
      });
    }
    await wait(5);
    clients.forEach((client, index) => {
      const { x, y } = match.player(client);
      const previous = last[index];
      if (previous) travelled[index] = (travelled[index] ?? 0) + Math.abs(x - previous.x);
      last[index] = { x, y };
    });
  }

  const seconds = (performance.now() - startedAt) / 1000;
  const savedUp = 5 / TICKS_PER_SECOND;
  const most = tuning.player.stances.walking.speedPerSecond * (seconds + savedUp) * 1.05;
  console.log({ travelled, most });
  expect(travelled[0]).toBeGreaterThan(most * 0.7);
  for (const distance of travelled) expect(distance).toBeLessThanOrEqual(most);
  expect(Number.isFinite(match.player(faker).aim)).toBe(true);
}, 10_000);

test("sending far too many messages gets a player cut off", async () => {
  const match = await startMatch("map-3");
  const client = await match.join();
  client.reconnection.enabled = false;
  const sender = client.input({ type: InputState });
  for (let count = 0; count < 400; count++) sender.send();
  await wait(300);
  expect(match.room.clients.length).toBe(0);
});

test("tickets are needed, work once, and can't be forged", async () => {
  const match = await startMatch("map-3");
  const ticket = signTicket(SECRET);
  await match.join(ticket);
  await expect(match.join(ticket)).rejects.toThrow("No valid ticket");
  await expect(match.join("")).rejects.toThrow("No valid ticket");
  await expect(match.join(signTicket("some other secret"))).rejects.toThrow("No valid ticket");
  await expect(match.join(signTicket(SECRET, Date.now() - 60_000))).rejects.toThrow("ticket");
});

test("a dropped player gets the same place back", async () => {
  const match = await startMatch("map-3");
  const client = await match.join();
  client.reconnection.minUptime = 0;
  await wait(100);
  match.player(client).x += 20;
  const { x } = match.player(client);
  const rejoined = new Promise<void>((resolve) => client.onReconnect(() => resolve()));
  match.room.clients[0]?.leave(4010);
  await rejoined;
  await wait(100);
  expect(match.room.state.playerCount).toBe(1);
  expect(match.player(client).x).toBe(x);
  expect(client.state.players.get(client.sessionId)?.x).toBe(x);
}, 10_000);

test("rejoining doesn't reveal where someone went in the meantime", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  watcher.reconnection.minUptime = 0;
  await wait(100);
  const target = match.player(other);
  match.player(watcher).aim = Math.PI;
  await wait(100);
  expect(watcher.state.players.has(other.sessionId)).toBe(true);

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
  expect(watcher.state.players.has(other.sessionId)).toBe(false);
}, 10_000);

function asSmallBytes(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeFloatLE(value);
  return bytes;
}

test("a hidden zombie never appears in the messages sent to a browser", async () => {
  const match = await startMatch("map-3");
  const watcher = await match.join();
  await wait(100);
  const viewer = match.player(watcher);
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

test("a shot hits a zombie where the shooter saw it, not where it has got to since", async () => {
  const match = await startMatch("map-3", 1);
  const client = await match.join();
  const { zombies } = match.room.state;
  while (zombies.size === 0) await wait(TICK_MS);
  const [zombie] = zombies.values();
  if (!zombie) throw new Error("No zombie arrived");
  const { x, y } = match.player(client);

  const predict = Predict.get(client, { mode: "lerp", delay: 100 });
  predict.attachAll("zombies", { mode: "lerp", fields: ["x", "y"] });
  const input = client.input({ type: InputState, renderDelay: 100 });
  // It runs back and forth across the shooter's view, covering 45 pixels in the time that is hidden.
  const startedAt = performance.now();
  const run = setInterval(() => {
    const along = ((performance.now() - startedAt) * 0.45) % 280;
    zombie.x = x + 150;
    zombie.y = y - 70 + (along < 140 ? along : 280 - along);
  }, 5);

  let missedBy = 0;
  while (zombie.condition === Condition.Up && performance.now() - startedAt < 4000) {
    predict.tick(performance.now());
    const [seen] = client.state.zombies.values();
    if (seen) {
      const seenAt = { x: predict.value(seen, "x"), y: predict.value(seen, "y") };
      missedBy = Math.max(missedBy, Math.abs(seenAt.y - zombie.y));
      input.data.aim = Math.atan2(seenAt.y - y, seenAt.x - x);
    }
    input.data.use = performance.now() - startedAt > 1000;
    input.send();
    await wait(TICK_MS);
  }
  clearInterval(run);
  console.log({ shots: match.player(client).shots, missedBy });
  expect(missedBy).toBeGreaterThan(tuning.zombies[ZombieKind.Walker].hitRadius * 2);
  expect(zombie.condition).toBe(Condition.Dead);
  expect(match.player(client).shots).toBeLessThanOrEqual(5);
}, 15_000);

test("asking to shoot non-stop never beats the pistol's rate", async () => {
  const match = await startMatch("map-3");
  const client = await match.join();
  await wait(100);
  const sender = client.input({ type: InputState });
  sender.data.use = true;
  const startedAt = performance.now();
  for (let sent = 0; sent < 60; sent++) {
    sender.send();
    sender.send();
    await wait(TICK_MS);
  }
  const ticks = (performance.now() - startedAt) / TICK_MS + fairness.catchUpTicks;
  const { shots } = match.player(client);
  expect(shots).toBeGreaterThan(5);
  expect(shots).toBeLessThanOrEqual(
    Math.ceil(ticks / tuning.items[Item.Pistol].ticksBetweenShots) + 1,
  );
}, 10_000);

test("only you are told your health", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  match.player(watcher).aim = Math.PI;
  await wait(100);
  expect(watcher.state.players.get(watcher.sessionId)?.health).toBe(100);
  expect(watcher.state.players.get(other.sessionId)?.condition).toBe(Condition.Up);
  expect(watcher.state.players.get(other.sessionId)?.health).toBeUndefined();
});

test("a hidden item never appears in the messages sent to a browser", async () => {
  const match = await startMatch("map-3");
  const watcher = await match.join();
  await wait(100);
  const viewer = match.player(watcher);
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

test("only you are told what is in your bag, and others only what you are holding", async () => {
  const match = await startMatch("map-3");
  const [watcher, other] = [await match.join(), await match.join()];
  await wait(100);
  const target = match.player(other);
  target.bag[1] = Item.Medkit;
  target.ammoGained = 40;
  match.player(watcher).aim = Math.PI;
  await wait(150);
  const seen = watcher.state.players.get(other.sessionId);
  expect(seen?.holding).toBe(Item.Pistol);
  expect(seen?.bag?.length ?? 0).toBe(0);
  expect(seen?.ammoGained).toBeUndefined();
  const own = other.state.players.get(other.sessionId);
  expect([...(own?.bag ?? [])].slice(0, 2)).toEqual([Item.Pistol, Item.Medkit]);
  expect(own?.ammoGained).toBe(40);
});
