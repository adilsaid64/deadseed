import { countUp } from "../counter.ts";
import type { Point } from "../geometry.ts";
import type { Gun } from "../kinds.ts";
import { guns } from "../tuning.ts";
import type { TileGrid } from "../world/tiles.ts";
import type { PlayerBody, PlayerInput } from "./player.ts";
import type { StanceRules } from "./stance.ts";
import { sightDistance, type Viewer } from "./vision.ts";

/** Fires if they want to and the gun is ready. Returns whether it did. */
export function pullTrigger(
  body: PlayerBody,
  input: PlayerInput,
  { canShoot }: StanceRules,
): boolean {
  if (body.shotCooldownTicks > 0) body.shotCooldownTicks--;
  if (!input.shoot || !canShoot || body.shotCooldownTicks > 0) return false;
  body.shotCooldownTicks = guns[body.gun].ticksBetweenShots;
  body.shots = countUp(body.shots);
  return true;
}

interface Target extends Point {
  /** How close to its middle a shot has to pass. */
  readonly hitRadius: number;
}

interface Shot<T> {
  /** How far it went before something stopped it. */
  readonly distance: number;
  /** The first thing it hit, unless that was a wall, a tree or nothing. */
  readonly target: T | undefined;
}

/**
 * Where a shot ends. The server uses this to decide what was hit, and browsers to draw it. Anything
 * that blocks sight stops a shot.
 */
export function traceShot<T extends Target>(
  map: TileGrid,
  { x, y, aim }: Viewer,
  gun: Gun,
  targets: Iterable<T>,
): Shot<T> {
  const [across, down] = [Math.cos(aim), Math.sin(aim)];
  let distance = sightDistance(map, { x, y }, across, down, guns[gun].range);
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
