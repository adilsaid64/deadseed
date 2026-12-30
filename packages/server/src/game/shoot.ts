import { type GameMap, type Gun, type Point, traceShots, type Viewer } from "@deadseed/shared";
import type { PlayerState, ZombieState } from "@deadseed/shared/messages";
import type { Doors } from "./Doors.ts";
import { gunDamage } from "./tuning.ts";

/** Anyone or anything a bullet can hurt. */
export interface Shootable {
  readonly state: PlayerState | ZombieState;
  readonly hitRadius: number;
  /** How much it really hurts, and what else happens, is up to whoever was hit. */
  beShot(damage: number, aim: number, map: GameMap): void;
}

interface Shot<T> {
  readonly map: GameMap;
  readonly doors: Doors;
  readonly from: Viewer;
  readonly gun: Gun;
  readonly targets: readonly T[];
  /** Judging by this means good aim counts on a slow connection. */
  readonly whereSeen: (target: T) => Point;
}

/** From the edge of whatever stopped a shot, far enough in to tell what it was. */
const JUST_INSIDE = 1;

/** Fires a gun once. Returns everyone it hit. A door in the way is damaged too. */
export function shoot<T extends Shootable>(shot: Shot<T>): T[] {
  const { map, doors, from, gun, targets, whereSeen } = shot;
  const places = targets.map((victim) => ({
    victim,
    hitRadius: victim.hitRadius,
    ...whereSeen(victim),
  }));
  // Several pellets hitting the same one count as one bigger hit.
  const damage = new Map<T, number>();
  for (const { aim, distance, target } of traceShots(map, from, gun, places)) {
    if (target) damage.set(target.victim, (damage.get(target.victim) ?? 0) + gunDamage[gun]);
    else doors.damageAt(pointAlong(from, aim, distance + JUST_INSIDE), gunDamage[gun]);
  }
  for (const [victim, total] of damage) victim.beShot(total, from.aim, map);
  return [...damage.keys()];
}

function pointAlong({ x, y }: Point, aim: number, distance: number): Point {
  return { x: x + Math.cos(aim) * distance, y: y + Math.sin(aim) * distance };
}
