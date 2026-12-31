import {
  type GameMap,
  type Point,
  slide,
  stanceAt,
  TICKS_PER_SECOND,
  tuning,
  turnTowards,
  type ZombieKind,
} from "@deadseed/shared";
import { ZombieState } from "@deadseed/shared/messages";
import type { Doors } from "../Doors.ts";
import { Life } from "../Life.ts";
import type { Survivor } from "../Survivor.ts";
import type { Shootable } from "../shoot.ts";
import { horde, zombieKinds } from "../tuning.ts";
import type { ChaseMap } from "./ChaseMap.ts";

export interface Beginning extends Point {
  readonly kind: ZombieKind;
  /** 1 is as fast as its kind usually is. */
  readonly speed: number;
  readonly aim?: number;
  /** Stays where it is until it is woken or shot. */
  readonly isAsleep?: boolean;
}

/** A door is bitten from its edge, but its middle is what a zombie walks towards. */
const HALF_TILE = tuning.world.tileSize / 2;

interface Surroundings {
  readonly map: GameMap;
  readonly doors: Doors;
  readonly ways: ChaseMap;
}

/** One zombie. Browsers are only ever sent its `state`. */
export class Zombie implements Shootable {
  readonly state: ZombieState;
  readonly #kind: (typeof zombieKinds)[ZombieKind];
  readonly #life: Life;
  readonly #speed: number;
  #ticksUntilBite = 0;
  #isAsleep: boolean;

  constructor({ x, y, kind, speed, aim = 0, isAsleep = false }: Beginning) {
    this.state = new ZombieState().assign({ x, y, aim, kind });
    this.#kind = zombieKinds[kind];
    this.#speed = speed;
    this.#isAsleep = isAsleep;
    this.#life = new Life(this.state, this.#kind.health);
  }

  get hitRadius(): number {
    return tuning.zombies[this.state.kind].hitRadius;
  }

  get isAsleep(): boolean {
    return this.#isAsleep;
  }

  wake(): void {
    this.#isAsleep = false;
  }

  /** For one that has got what it came for. */
  sleep(): void {
    this.#isAsleep = true;
  }

  get distractedWithin(): number {
    return this.#kind.distractedWithin;
  }

  get isAlive(): boolean {
    return !this.#life.isOver;
  }

  /** Whether its body has been lying there long enough. */
  get isGone(): boolean {
    return this.#life.ticksDead > horde.ticksBodiesLast;
  }

  /** Moves one tick towards a person, or along its way, and bites them or any door it meets. */
  chase(prey: Survivor | undefined, { map, doors, ways }: Surroundings): void {
    if (this.#isAsleep) return;
    const distance = prey ? distanceBetween(this.state, prey.state) : Infinity;
    const isClose = distance < horde.chargesWithin;
    const target = prey && isClose && ways.isStraight(this.state, prey.state) ? prey : undefined;
    const goal = target ? target.state : ways.nextStop(this.state);
    if (goal && distance > horde.stopsAt) this.#walkTowards(goal, map);
    if (goal) this.#face(goal);
    if (!goal || this.#ticksUntilBite > 0) return;
    const { biteDamage, doorDamage, ticksBetweenBites } = this.#kind;
    const reach = this.hitRadius + horde.bitesWithin;
    if (target) {
      if (distance >= reach) return;
      target.bite(biteDamage);
    } else {
      if (distanceBetween(this.state, goal) >= reach + HALF_TILE) return;
      if (!doors.damageAt(goal, doorDamage)) return;
    }
    this.#ticksUntilBite = ticksBetweenBites;
  }

  beShot(damage: number, shotAim: number, map: GameMap): void {
    this.wake();
    this.#life.lose(damage);
    const { pushedBackByShot } = horde;
    const [across, down] = [Math.cos(shotAim), Math.sin(shotAim)];
    slide(this.state, across * pushedBackByShot, down * pushedBackByShot, map);
  }

  countTick(): void {
    if (this.#ticksUntilBite > 0) this.#ticksUntilBite--;
    this.#life.countTick();
  }

  #walkTowards(goal: Point, map: GameMap): void {
    const { x, y } = this.state;
    const distance = distanceBetween(this.state, goal);
    if (distance === 0) return;
    const speed = this.#kind.speedPerSecond[stanceAt(map, this.state)] * this.#speed;
    const step = Math.min(distance, speed / TICKS_PER_SECOND);
    slide(this.state, ((goal.x - x) / distance) * step, ((goal.y - y) / distance) * step, map);
  }

  #face(goal: Point): void {
    const { x, y, aim } = this.state;
    const wanted = Math.atan2(goal.y - y, goal.x - x);
    this.state.aim = turnTowards(aim, wanted, horde.turnPerSecond / TICKS_PER_SECOND);
  }
}

export function distanceBetween(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}
