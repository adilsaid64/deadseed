import type { PlayerInput } from "@deadseed/shared";
import { Survivor } from "./Survivor.ts";
import { survival } from "./tuning.ts";

/** Things the game's tests share. */

export const still: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aim: 0,
  dash: false,
  use: false,
  slot: 0,
  pickUp: false,
  drop: false,
};

/** They have been there long enough to be hurt. */
export function personAt(x: number, y: number, onDeath: () => void = () => {}): Survivor {
  const person = new Survivor({ x, y, squad: 0, onDeath });
  for (let tick = 0; tick < survival.safeTicksAfterArriving; tick++) person.countTick();
  return person;
}
