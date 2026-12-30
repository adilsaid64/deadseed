import { countUp } from "../counter.ts";
import type { Point } from "../geometry.ts";
import { items } from "../tuning.ts";
import type { TileGrid } from "../world/tiles.ts";
import { ammoLeft, countFired } from "./ammo.ts";
import { ammoFor, type Gun, isGun } from "./items.ts";
import type { Carried, PlayerBody, PlayerInput } from "./player.ts";
import type { StanceRules } from "./stance.ts";
import { sightDistance, type Viewer } from "./vision.ts";

/** Fires if they want to, are holding a gun, and it is ready. Returns the gun, if it did. */
export function pullTrigger(
  body: PlayerBody,
  input: PlayerInput,
  { canUseItems }: StanceRules,
  carried: Carried,
): Gun | undefined {
  // Counts down whatever they hold, so swapping guns is never a way to shoot sooner.
  if (body.shotCooldownTicks > 0) body.shotCooldownTicks--;
  const gun = body.holding;
  if (!input.use || input.repair || !canUseItems || body.shotCooldownTicks > 0 || !isGun(gun))
    return undefined;
  const ammo = ammoFor(gun);
  if (ammo) {
    if (ammoLeft(ammo, carried, body) <= 0) return undefined;
    countFired(ammo, body);
  }
  body.shotCooldownTicks = items[gun].ticksBetweenShots;
  body.shots = countUp(body.shots);
  return gun;
}

interface Target extends Point {
  /** How close to its middle a shot has to pass. */
  readonly hitRadius: number;
}

interface Shot<T> {
  readonly aim: number;
  /** How far it went before something stopped it. */
  readonly distance: number;
  /** The first thing it hit, unless that was a wall, a tree or nothing. */
  readonly target: T | undefined;
}

/**
 * Where everything a gun fires ends up: one for each pellet. The server uses this to decide what was
 * hit, and browsers to draw it. Pellets always spread the same way, so both agree.
 */
export function traceShots<T extends Target>(
  map: TileGrid,
  { x, y, aim: middle }: Viewer,
  gun: Gun,
  targets: readonly T[],
): Shot<T>[] {
  const { pellets, range, spread } = items[gun];
  return Array.from({ length: pellets }, (_, pellet) => {
    const across = pellets === 1 ? 0 : pellet / (pellets - 1) - 0.5;
    const aim = middle + across * spread;
    return { aim, ...traceLine(map, { x, y, aim }, range, targets) };
  });
}

/** Anything that blocks sight stops a shot. */
function traceLine<T extends Target>(
  map: TileGrid,
  { x, y, aim }: Viewer,
  range: number,
  targets: readonly T[],
): Omit<Shot<T>, "aim"> {
  const [across, down] = [Math.cos(aim), Math.sin(aim)];
  let distance = sightDistance(map, { x, y }, across, down, range);
  let hit: T | undefined;
  for (const target of targets) {
    const ahead = (target.x - x) * across + (target.y - y) * down;
    const toTheSide = (target.x - x) * down - (target.y - y) * across;
    if (ahead <= 0 || Math.abs(toTheSide) > target.hitRadius) continue;
    const edge = Math.max(0, ahead - Math.sqrt(target.hitRadius ** 2 - toTheSide ** 2));
    if (edge >= distance) continue;
    distance = edge;
    hit = target;
  }
  return { distance, target: hit };
}
