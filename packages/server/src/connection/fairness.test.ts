import { Predict } from "@colyseus/sdk";
import { Condition, Item, TICKS_PER_SECOND, tuning, ZombieKind } from "@deadseed/shared";
import { InputState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { fairness, survival } from "../game/tuning.ts";
import { townSquare } from "../game/world/places.ts";
import { limits } from "./limits.ts";
import { hostMatches, startMatch, TICK_MS, wait } from "./testing.ts";

hostMatches();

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
  for (let count = 0; count < 2 * limits.messagesPerSecond; count++) sender.send();
  await wait(300);
  expect(match.room.clients.length).toBe(0);
});

test("someone whose connection was stuck isn't cut off when everything arrives at once", async () => {
  const match = await startMatch("map-3");
  const client = await match.join();
  client.reconnection.enabled = false;
  const sender = client.input({ type: InputState });
  const inputs = limits.longestSilenceSeconds * TICKS_PER_SECOND;
  for (let count = 0; count < inputs; count++) sender.send();
  await wait(300);
  expect(match.room.clients.length).toBe(1);
});

test("a shot hits a zombie where the shooter saw it, not where it has got to since", async () => {
  const match = await startMatch("map-3", { mostZombies: 1 });
  const client = await match.join();
  const { zombies } = match.room.state;
  while (zombies.size === 0) await wait(TICK_MS);
  const [zombie] = zombies.values();
  if (!zombie) throw new Error("No zombie arrived");
  match.player(client).assign(townSquare(match.map));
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

test("a shot hits a person who has just run out of its way, if the shooter still saw them", async () => {
  const match = await startMatch("map-3");
  const [shooter, runner] = [await match.join(), await match.join()];
  const { x, y } = townSquare(match.map);
  match.player(shooter).assign({ x, y });
  const target = match.player(runner);
  target.assign({ x: x + 120, y });
  await wait(1000 * (survival.safeTicksAfterArriving / TICKS_PER_SECOND + 0.2));

  Predict.get(shooter, { mode: "lerp", delay: 100 });
  const input = shooter.input({ type: InputState, renderDelay: 100 });
  input.data.use = true;
  // Further than a shot can miss by, too recently for the shooter to have seen.
  target.y = y + 40;
  input.send();
  await wait(100);
  expect(match.player(shooter).shots).toBe(1);
  expect(target.hits).toBe(1);
}, 10_000);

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
