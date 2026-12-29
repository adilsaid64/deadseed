import { expect, test } from "vitest";
import { createRandom } from "../random.ts";
import { dash, player, TICKS_PER_SECOND } from "../tuning.ts";
import { generateMap } from "../world/map.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import { isBlocked, type PlayerBody, type PlayerInput, stepPlayer } from "./movement.ts";
import { spawnPoint } from "./spawning.ts";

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
    expect(Math.hypot(body.x - 400, body.y - 400)).toBeCloseTo(player.speedPerSecond);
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

test("nobody ends up inside a wall, whatever they press", () => {
  const random = createRandom(1);
  const choose = (): number => Math.floor(random() * 3) - 1;
  for (let number = 0; number < 40; number++) {
    const map = generateMap(`walk-${number}`);
    const spawn = spawnPoint(map, number % 12);
    const body = bodyAt(spawn.x, spawn.y);
    expect(isBlocked(map, body.x, body.y)).toBe(false);
    let input = still;
    for (let tick = 0; tick < 1500; tick++) {
      if (tick % 20 === 0) input = { moveX: choose(), moveY: choose(), aim: 0, dash: true };
      stepPlayer(body, input, map);
      expect(isBlocked(map, body.x, body.y)).toBe(false);
    }
  }
});
