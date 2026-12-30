import type { Condition, Gun } from "../kinds.ts";

/** Everything about a player that the rules can change. */
export interface PlayerBody {
  x: number;
  y: number;
  /** Which way the player faces. */
  aim: number;
  condition: Condition;
  /** The last direction moved in, which is the way a dash goes. */
  headingX: number;
  headingY: number;
  dashTicksLeft: number;
  dashCooldownTicks: number;
  gun: Gun;
  shotCooldownTicks: number;
  /** A count, made with `countUp`. */
  shots: number;
}

/** What a player wants to do in one tick. */
export interface PlayerInput {
  /** Only the direction matters. Bigger numbers never make anyone faster. */
  readonly moveX: number;
  readonly moveY: number;
  /** Which way the player wants to face. */
  readonly aim: number;
  readonly dash: boolean;
  readonly shoot: boolean;
}
