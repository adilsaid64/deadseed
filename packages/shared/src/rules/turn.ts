import { turnTowards } from "../geometry.ts";
import { player, TICKS_PER_SECOND } from "../tuning.ts";
import type { TileGrid } from "../world/tiles.ts";
import { isDashReady, move } from "./movement.ts";
import type { PlayerBody, PlayerInput } from "./player.ts";
import { pullTrigger } from "./shooting.ts";
import { stanceAt } from "./stance.ts";

/**
 * Everything one player does in one tick. The server and the browser's prediction both run this.
 * What they can do depends on their condition, then their stance. Returns whether they fired.
 */
export function takeTurn(body: PlayerBody, input: PlayerInput, map: TileGrid): boolean {
  if (!player.conditions[body.condition].canAct) return false;
  const stance = player.stances[stanceAt(map, body)];
  body.aim = turnTowards(body.aim, input.aim, player.turnPerSecond / TICKS_PER_SECOND);
  move(body, input, stance, map);
  return pullTrigger(body, input, stance);
}

/** Whether asking to dash now would do anything. */
export function canDash(body: Readonly<PlayerBody>, map: TileGrid): boolean {
  const { conditions, stances } = player;
  return conditions[body.condition].canAct && isDashReady(body, stances[stanceAt(map, body)]);
}
