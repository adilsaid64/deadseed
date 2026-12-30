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
import { Life } from "../Life.ts";
import type { Survivor } from "../Survivor.ts";
import type { Shootable } from "../shoot.ts";
import { horde, zombieKinds } from "../tuning.ts";
import type { ChaseMap } from "./ChaseMap.ts";

interface Beginning extends Point {
  readonly kind: ZombieKind;
  /** 1 is as fast as its kind usually is. */
  readonly speed: number;
}

/** One zombie. Browsers are only ever sent its `state`. */
export class Zombie implements Shootable {
  readonly state: ZombieState;
  readonly #kind: (typeof zombieKinds)[ZombieKind];
  readonly #life: Life;
  readonly #speed: number;
  #ticksUntilBite = 0;

  constructor({ x, y, kind, speed }: Beginning) {
    this.state = new ZombieState().assign({ x, y, aim: 0, kind });
    this.#kind = zombieKinds[kind];
    this.#speed = speed;
    this.#life = new Life(this.state, this.#kind.health);
  }

  get hitRadius(): number {
    return tuning.zombies[this.state.kind].hitRadius;
  }

  get isAlive(): boolean {
    return !this.#life.isOver;
  }

  /** Whether its body has been lying there long enough. */
  get isGone(): boolean {
    return this.#life.ticksDead > horde.ticksBodiesLast;
  }

  /** Moves one tick towards a person, and bites them if it can. */
  chase(prey: Survivor | undefined, ways: ChaseMap, map: GameMap): void {
    if (!prey) return;
    const distance = distanceBetween(this.state, prey.state);
    const canCharge = distance < horde.chargesWithin && ways.isStraight(this.state, prey.state);
    const goal = canCharge ? prey.state : ways.nextStop(this.state);
    if (goal && distance > horde.stopsAt) this.#walkTowards(goal, map);
    if (goal) this.#face(goal);
    if (canCharge && distance < horde.bitesWithin && this.#ticksUntilBite === 0) {
      this.#ticksUntilBite = this.#kind.ticksBetweenBites;
      prey.bite(this.#kind.biteDamage);
    }
  }

  beShot(damage: number, shotAim: number, map: GameMap): void {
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
