import type { Condition, Holdable } from "../kinds.ts";
import type { AmmoFired, AmmoGained } from "./ammo.ts";

/** Everything about a player that the rules can change. */
export interface PlayerBody extends AmmoFired {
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
  /** Which place in their bag they have chosen, from 0. */
  slot: number;
  /** What is in that place, so also in their hands. */
  holding: Holdable;
  shotCooldownTicks: number;
  /** A count, made with `countUp`. */
  shots: number;
}

/**
 * What a player carries. The rules read this but never change it, because only the server decides
 * who picked up what.
 */
export interface Carried extends Readonly<AmmoGained> {
  /** One for each place. */
  readonly bag: ArrayLike<Holdable>;
}

/** What a player wants to do in one tick. */
export interface PlayerInput {
  /** Only the direction matters. Bigger numbers never make anyone faster. */
  readonly moveX: number;
  readonly moveY: number;
  /** Which way the player wants to face. */
  readonly aim: number;
  readonly dash: boolean;
  /** Use whatever is in their hands. */
  readonly use: boolean;
  /** Repair a door of their base. Their hands are busy while they ask to, even if there is none. */
  readonly repair: boolean;
  /** Which place in their bag to hold. */
  readonly slot: number;
  /** Take the nearest thing in reach, other than ammo, which needs no asking. Only the server acts on this and `drop`. */
  readonly pickUp: boolean;
  readonly drop: boolean;
}
