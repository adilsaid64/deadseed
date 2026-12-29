import { expect, test } from "vitest";
import { dash, player, TICKS_PER_SECOND } from "../tuning.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import { type PlayerBody, type PlayerInput, stepPlayer } from "./movement.ts";

const still: PlayerInput = { moveX: 0, moveY: 0, aim: 0, dash: false };

function openField(): TileGrid {
  return { size: 40, tiles: new Uint8Array(40 * 40) };
}

function bodyAt(x: number, y: number): PlayerBody {
  return { x, y, aim: 0, headingX: 1, headingY: 0, dashTicksLeft: 0, dashCooldownTicks: 0 };
}

test("walks at the right speed, and no faster on a diagonal", () => {
  for (const [moveX, moveY] of [
    [1, 0],
    [1, 1],
  ] as const) {
    const body = bodyAt(400, 400);
    for (let tick = 0; tick < TICKS_PER_SECOND; tick++) {
      stepPlayer(body, { ...still, moveX, moveY }, openField());
    }
    expect(Math.hypot(body.x - 400, body.y - 400)).toBeCloseTo(
      player.stances.walking.speedPerSecond,
    );
  }
});

test("dashes once, then has to wait", () => {
  const body = bodyAt(200, 400);
  for (let tick = 0; tick < dash.cooldownInTicks; tick++) {
    stepPlayer(body, { ...still, dash: true }, openField());
  }
  const oneDash = (dash.speedPerSecond / TICKS_PER_SECOND) * dash.lengthInTicks;
  expect(body.x - 200).toBeCloseTo(oneDash);
});

test("stops at a wall and slides along it", () => {
  const map = openField();
  for (let y = 0; y < map.size; y++) map.tiles[y * map.size + 12] = Tile.Wall;
  const body = bodyAt(440, 400);
  for (let tick = 0; tick < 60; tick++) stepPlayer(body, { ...still, moveX: 1, moveY: 1 }, map);
  expect(body.x).toBeLessThan(12 * 40 - player.bodyRadius);
  expect(body.y).toBeGreaterThan(600);
});

test("can't turn faster than the limit, and turns the short way round", () => {
  const body = bodyAt(400, 400);
  body.aim = 3;
  stepPlayer(body, { ...still, aim: -3 }, openField());
  expect(body.aim).toBeCloseTo(-3);
  stepPlayer(body, { ...still, aim: 0 }, openField());
  expect(Math.abs(body.aim + 3)).toBeCloseTo(player.turnPerSecond / TICKS_PER_SECOND);
});

/** Water from x = 480 onwards, or for as many tiles as asked. */
function lakeside(width = 28): TileGrid {
  const map = openField();
  for (let y = 0; y < map.size; y++) {
    for (let x = 12; x < 12 + width; x++) map.tiles[y * map.size + x] = Tile.Water;
  }
  return map;
}

test("swims slower than walking", () => {
  const map = lakeside();
  const body = bodyAt(600, 400);
  for (let tick = 0; tick < TICKS_PER_SECOND; tick++) {
    stepPlayer(body, { ...still, moveX: 1 }, map);
  }
  expect(body.x - 600).toBeCloseTo(player.stances.swimming.speedPerSecond);
});

test("water stops a dash, and you can't start one there", () => {
  const map = lakeside();
  const diver = bodyAt(470, 400);
  for (let tick = 0; tick < 10; tick++) stepPlayer(diver, { ...still, dash: true }, map);
  expect(diver.dashTicksLeft).toBe(0);
  expect(diver.x).toBeLessThan(530);

  const swimmer = bodyAt(600, 400);
  stepPlayer(swimmer, { ...still, dash: true }, map);
  expect([swimmer.x, swimmer.dashCooldownTicks]).toEqual([600, 0]);
});

test("a narrow stream doesn't stop a dash", () => {
  const body = bodyAt(470, 400);
  const dashing = { ...still, dash: true };
  for (let tick = 0; tick < dash.lengthInTicks; tick++) stepPlayer(body, dashing, lakeside(1));
  const oneDash = (dash.speedPerSecond / TICKS_PER_SECOND) * dash.lengthInTicks;
  expect(body.x - 470).toBeCloseTo(oneDash);
});
