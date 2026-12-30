import { turnTowards } from "../geometry.ts";
import { Item } from "../kinds.ts";
import { player, TICKS_PER_SECOND } from "../tuning.ts";
import type { Area } from "../world/map.ts";
import type { TileGrid } from "../world/tiles.ts";
import type { Gun } from "./items.ts";
import { isDashReady, move } from "./movement.ts";
import type { Carried, PlayerBody, PlayerInput } from "./player.ts";
import { pullTrigger } from "./shooting.ts";
import { stanceAt } from "./stance.ts";

/**
 * Everything one player does in one tick. The server and the browser's prediction both run this.
 * What they can do depends on their condition, then their stance. Returns the gun they fired, if
 * they did. Shut doors stop them, except those that open for them.
 */
export function takeTurn(
  body: PlayerBody,
  input: PlayerInput,
  map: TileGrid,
  carried: Carried,
  openDoors: readonly Area[] = [],
): Gun | undefined {
  // Even the dead can choose what they will be holding once they are back.
  body.slot = input.slot;
  body.holding = carried.bag[body.slot] ?? Item.Nothing;
  if (!player.conditions[body.condition].canAct) return undefined;
  const stance = player.stances[stanceAt(map, body)];
  body.aim = turnTowards(body.aim, input.aim, player.turnPerSecond / TICKS_PER_SECOND);
  move(body, input, stance, map, openDoors);
  return pullTrigger(body, input, stance, carried);
}

/** Whether asking to dash now would do anything. */
export function canDash(body: Readonly<PlayerBody>, map: TileGrid): boolean {
  const { conditions, stances } = player;
  return conditions[body.condition].canAct && isDashReady(body, stances[stanceAt(map, body)]);
}
