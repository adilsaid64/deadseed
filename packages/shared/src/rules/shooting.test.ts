import { expect, test } from "vitest";
import { Gun } from "../kinds.ts";
import { guns } from "../tuning.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import { traceShot } from "./shooting.ts";
import { bodyAt, lakeside, still } from "./testing.ts";
import { takeTurn } from "./turn.ts";

const hitRadius = 15;
const shooter = { x: 420, y: 420, aim: 0 };

function field(...walls: number[]): TileGrid {
  const map = { size: 40, tiles: new Uint8Array(40 * 40) };
  for (const x of walls) map.tiles[10 * 40 + x] = Tile.Wall;
  return map;
}

test("a shot hits the nearest thing in its way", () => {
  const [near, far] = [
    { x: 600, y: 425, hitRadius },
    { x: 700, y: 420, hitRadius },
  ];
  const shot = traceShot(field(), shooter, Gun.Pistol, [far, near]);
  expect(shot.target).toBe(near);
  expect(shot.distance).toBeCloseTo(180 - Math.sqrt(hitRadius ** 2 - 25));
});

test("a shot misses what is beside, behind, out of range or past a wall", () => {
  const miss = { distance: guns[Gun.Pistol].range, target: undefined };
  const justMissed = { x: 600, y: 420 + hitRadius + 1, hitRadius };
  expect(traceShot(field(), shooter, Gun.Pistol, [justMissed])).toEqual(miss);
  expect(traceShot(field(), shooter, Gun.Pistol, [{ x: 380, y: 420, hitRadius }])).toEqual(miss);
  expect(traceShot(field(), shooter, Gun.Pistol, [{ x: 1200, y: 420, hitRadius }])).toEqual(miss);
  const wall = traceShot(field(13), shooter, Gun.Pistol, [{ x: 600, y: 420, hitRadius }]);
  expect(wall).toEqual({ distance: 100, target: undefined });
});

test("something close enough to touch can still be hit", () => {
  const close = { x: 424, y: 420, hitRadius };
  expect(traceShot(field(), shooter, Gun.Pistol, [close])).toEqual({ distance: 0, target: close });
});

test("a bigger target is easier to hit", () => {
  const beside = { x: 600, y: 445 };
  const hits = (size: number): boolean =>
    traceShot(field(), shooter, Gun.Pistol, [{ ...beside, hitRadius: size }]).target !== undefined;
  expect([hits(15), hits(30)]).toEqual([false, true]);
});

test("holding the trigger fires at a steady rate, but not while swimming", () => {
  const walker = bodyAt(200, 400);
  const swimmer = bodyAt(600, 400);
  const map = lakeside();
  for (let tick = 0; tick < guns[Gun.Pistol].ticksBetweenShots * 5; tick++) {
    takeTurn(walker, { ...still, shoot: true }, map);
    takeTurn(swimmer, { ...still, shoot: true }, map);
  }
  expect([walker.shots, swimmer.shots]).toEqual([5, 0]);
});
