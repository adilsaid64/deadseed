import type { Condition, Item } from "../kinds.ts";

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
  /** Which place in their bag they have chosen, from 0. */
  slot: number;
  /** What is in that place, so also in their hands. */
  holding: Item;
  shotCooldownTicks: number;
  /** A count, made with `countUp`. */
  shots: number;
  /** All the rounds they have ever fired from guns that need ammo. */
  ammoFired: number;
}

/**
 * What a player carries. The rules read this but never change it, because only the server decides
 * who picked up what.
 */
export interface Carried {
  /** One for each place. */
  readonly bag: ArrayLike<Item>;
  /**
   * All the rounds they have ever gained, less any they lost. Kept apart from `ammoFired` so that
   * the server and the browser's prediction never change the same number.
   */
  readonly ammoGained: number;
}

export function ammoLeft(player: Pick<Carried & PlayerBody, "ammoGained" | "ammoFired">): number {
  return player.ammoGained - player.ammoFired;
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
  /** Which place in their bag to hold. */
  readonly slot: number;
  /** Take the nearest thing in reach. Only the server acts on this and `drop`. */
  readonly pickUp: boolean;
  readonly drop: boolean;
}
