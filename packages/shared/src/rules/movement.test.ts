import { expect, test } from "vitest";
import { dash, player, TICKS_PER_SECOND } from "../tuning.ts";
import { Tile } from "../world/tiles.ts";
import { bodyAt, lakeside, openField, still } from "./testing.ts";
import { canDash, takeTurn } from "./turn.ts";

test("walks at the right speed, and no faster on a diagonal or with bigger numbers", () => {
  for (const [moveX, moveY] of [
    [1, 0],
    [1, 1],
    [37, -100],
  ] as const) {
    const body = bodyAt(400, 400);
    for (let tick = 0; tick < TICKS_PER_SECOND; tick++) {
      takeTurn(body, { ...still, moveX, moveY }, openField());
    }
    expect(Math.hypot(body.x - 400, body.y - 400)).toBeCloseTo(
      player.stances.walking.speedPerSecond,
    );
  }
});

test("dashes once, then has to wait", () => {
  const body = bodyAt(200, 400);
  expect(canDash(body, openField())).toBe(true);
  for (let tick = 0; tick < dash.cooldownInTicks; tick++) {
    takeTurn(body, { ...still, dash: true }, openField());
    expect(canDash(body, openField())).toBe(false);
  }
  const oneDash = (dash.speedPerSecond / TICKS_PER_SECOND) * dash.lengthInTicks;
  expect(body.x - 200).toBeCloseTo(oneDash);
});

test.each([Tile.Wall, Tile.Furniture])("stops at tile %i and slides along it", (tile) => {
  const map = openField();
  for (let y = 0; y < map.size; y++) map.tiles[y * map.size + 12] = tile;
  const body = bodyAt(440, 400);
  for (let tick = 0; tick < 60; tick++) takeTurn(body, { ...still, moveX: 1, moveY: 1 }, map);
  expect(body.x).toBeLessThan(12 * 40 - player.bodyRadius);
  expect(body.y).toBeGreaterThan(600);
});

test("can't turn faster than the limit, and turns the short way round", () => {
  const body = bodyAt(400, 400);
  body.aim = 3;
  takeTurn(body, { ...still, aim: -3 }, openField());
  expect(body.aim).toBeCloseTo(-3);
  takeTurn(body, { ...still, aim: 0 }, openField());
  expect(Math.abs(body.aim + 3)).toBeCloseTo(player.turnPerSecond / TICKS_PER_SECOND);
});

test("swims slower than walking", () => {
  const map = lakeside();
  const body = bodyAt(600, 400);
  for (let tick = 0; tick < TICKS_PER_SECOND; tick++) {
    takeTurn(body, { ...still, moveX: 1 }, map);
  }
  expect(body.x - 600).toBeCloseTo(player.stances.swimming.speedPerSecond);
});

test("water stops a dash, and you can't start one there", () => {
  const map = lakeside();
  const diver = bodyAt(470, 400);
  for (let tick = 0; tick < 10; tick++) takeTurn(diver, { ...still, dash: true }, map);
  expect(diver.dashTicksLeft).toBe(0);
  expect(diver.x).toBeLessThan(530);

  const swimmer = bodyAt(600, 400);
  expect(canDash(swimmer, map)).toBe(false);
  takeTurn(swimmer, { ...still, dash: true }, map);
  expect([swimmer.x, swimmer.dashCooldownTicks]).toEqual([600, 0]);
});

test("a narrow stream doesn't stop a dash", () => {
  const body = bodyAt(470, 400);
  const dashing = { ...still, dash: true };
  for (let tick = 0; tick < dash.lengthInTicks; tick++) takeTurn(body, dashing, lakeside(1));
  const oneDash = (dash.speedPerSecond / TICKS_PER_SECOND) * dash.lengthInTicks;
  expect(body.x - 470).toBeCloseTo(oneDash);
});
