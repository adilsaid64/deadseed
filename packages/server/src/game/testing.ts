import type { PlayerInput } from "@deadseed/shared";
import { Survivor } from "./Survivor.ts";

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

export function personAt(x: number, y: number, onDeath: () => void = () => {}): Survivor {
  return new Survivor({ x, y, coat: 0, onDeath });
}
