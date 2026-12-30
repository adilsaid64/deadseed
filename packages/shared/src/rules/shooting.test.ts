import { expect, test } from "vitest";
import { Item } from "../kinds.ts";
import { items } from "../tuning.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import { ammoLeft } from "./ammo.ts";
import type { Gun } from "./items.ts";
import { traceShots } from "./shooting.ts";
import { act, bodyAt, lakeside, noAmmo, openField, still } from "./testing.ts";

const hitRadius = 15;
const shooter = { x: 420, y: 420, aim: 0 };

function field(...walls: number[]): TileGrid {
  const map = { size: 40, tiles: new Uint8Array(40 * 40) };
  for (const x of walls) map.tiles[10 * 40 + x] = Tile.Wall;
  return map;
}

/** Where the only pellet of a shot goes. */
function oneShot<T extends { x: number; y: number; hitRadius: number }>(
  map: TileGrid,
  from: typeof shooter,
  gun: Gun,
  targets: readonly T[],
) {
  const [shot] = traceShots(map, from, gun, targets);
  if (!shot) throw new Error("Nothing was fired");
  return { distance: shot.distance, target: shot.target };
}

test("a shot hits the nearest thing in its way", () => {
  const [near, far] = [
    { x: 600, y: 425, hitRadius },
    { x: 700, y: 420, hitRadius },
  ];
  const shot = oneShot(field(), shooter, Item.Pistol, [far, near]);
  expect(shot.target).toBe(near);
  expect(shot.distance).toBeCloseTo(180 - Math.sqrt(hitRadius ** 2 - 25));
});

test("a shot misses what is beside, behind, out of range or past a wall", () => {
  const miss = { distance: items[Item.Pistol].range, target: undefined };
  const justMissed = { x: 600, y: 420 + hitRadius + 1, hitRadius };
  expect(oneShot(field(), shooter, Item.Pistol, [justMissed])).toEqual(miss);
  expect(oneShot(field(), shooter, Item.Pistol, [{ x: 380, y: 420, hitRadius }])).toEqual(miss);
  expect(oneShot(field(), shooter, Item.Pistol, [{ x: 1200, y: 420, hitRadius }])).toEqual(miss);
  const wall = oneShot(field(13), shooter, Item.Pistol, [{ x: 600, y: 420, hitRadius }]);
  expect(wall).toEqual({ distance: 100, target: undefined });
});

test("something close enough to touch can still be hit", () => {
  const close = { x: 424, y: 420, hitRadius };
  expect(oneShot(field(), shooter, Item.Pistol, [close])).toEqual({ distance: 0, target: close });
});

test("a bigger target is easier to hit", () => {
  const beside = { x: 600, y: 445 };
  const hits = (size: number): boolean =>
    oneShot(field(), shooter, Item.Pistol, [{ ...beside, hitRadius: size }]).target !== undefined;
  expect([hits(15), hits(30)]).toEqual([false, true]);
});

test("holding the trigger fires at a steady rate, but not while swimming", () => {
  const walker = bodyAt(200, 400);
  const swimmer = bodyAt(600, 400);
  const map = lakeside();
  for (let tick = 0; tick < items[Item.Pistol].ticksBetweenShots * 5; tick++) {
    act(walker, { ...still, use: true }, map);
    act(swimmer, { ...still, use: true }, map);
  }
  expect([walker.shots, swimmer.shots]).toEqual([5, 0]);
});

test("a shotgun hits a crowd up close, but doesn't reach far", () => {
  const crowd = [-22, 0, 22].map((across) => ({ x: 520, y: 420 + across, hitRadius }));
  const shots = traceShots(field(), shooter, Item.Shotgun, crowd);
  expect(shots).toHaveLength(items[Item.Shotgun].pellets);
  expect(new Set(shots.map(({ target }) => target))).toEqual(new Set(crowd));
  const far = { x: 420 + items[Item.Shotgun].range + 40, y: 420, hitRadius };
  expect(traceShots(field(), shooter, Item.Shotgun, [far]).every(({ target }) => !target)).toBe(
    true,
  );
});

test("a gun that needs ammo stops when it runs out, and only a gun can be fired", () => {
  const body = bodyAt(400, 400);
  const carried = {
    bag: [Item.Rifle, Item.Medkit, Item.Nothing],
    ...noAmmo,
    heavyGained: 3,
    shellsGained: 9,
  };
  const fire = (slot: number): void => {
    for (let tick = 0; tick < 60; tick++)
      act(body, { ...still, slot, use: true }, openField(), carried);
  };
  fire(0);
  expect(body.shots).toBe(3);
  expect(ammoLeft(Item.HeavyRounds, carried, body)).toBe(0);
  fire(1);
  fire(2);
  fire(9);
  expect(body.shots).toBe(3);
  // Other guns' ammo is no use to it, and wasn't touched.
  expect(ammoLeft(Item.Shells, carried, body)).toBe(9);
});

test("swapping guns is never a way to shoot sooner", () => {
  const body = bodyAt(400, 400);
  const carried = { bag: [Item.Shotgun, Item.Pistol], ...noAmmo, shellsGained: 10 };
  const using = { ...still, use: true };
  act(body, using, openField(), carried);
  for (let tick = 1; tick < items[Item.Shotgun].ticksBetweenShots; tick++) {
    act(body, { ...using, slot: 1 }, openField(), carried);
  }
  expect(body.shots).toBe(1);
  act(body, { ...using, slot: 1 }, openField(), carried);
  expect(body.shots).toBe(2);
});
