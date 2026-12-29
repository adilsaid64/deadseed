import { turnTowards } from "../geometry.ts";
import { dash, player, TICKS_PER_SECOND } from "../tuning.ts";
import { blocksMoving, type TileGrid, tileAtPoint } from "../world/tiles.ts";
import { stanceAt } from "./stance.ts";

export interface PlayerBody {
  x: number;
  y: number;
  /** Which way the player faces. */
  aim: number;
  /** The last direction moved in, which is the way a dash goes. */
  headingX: number;
  headingY: number;
  dashTicksLeft: number;
  dashCooldownTicks: number;
}

export interface PlayerInput {
  /** -1, 0 or 1. */
  readonly moveX: number;
  readonly moveY: number;
  /** Which way the player wants to face. */
  readonly aim: number;
  readonly dash: boolean;
}

/** Moves one player forward by one tick. The server and the browser's prediction both run this. */
export function stepPlayer(body: PlayerBody, input: PlayerInput, map: TileGrid): void {
  body.aim = turnTowards(body.aim, input.aim, player.turnPerSecond / TICKS_PER_SECOND);

  const length = Math.hypot(input.moveX, input.moveY);
  const isMoving = length > 0;
  if (isMoving && body.dashTicksLeft === 0) {
    body.headingX = input.moveX / length;
    body.headingY = input.moveY / length;
  }

  if (body.dashCooldownTicks > 0) body.dashCooldownTicks--;
  const { speedPerSecond, canDash } = player.stances[stanceAt(map, body)];
  if (!canDash) body.dashTicksLeft = 0;
  else if (input.dash && body.dashCooldownTicks === 0) {
    body.dashTicksLeft = dash.lengthInTicks;
    body.dashCooldownTicks = dash.cooldownInTicks;
  }

  if (body.dashTicksLeft > 0) {
    body.dashTicksLeft--;
    moveBody(body, dash.speedPerSecond / TICKS_PER_SECOND, map);
  } else if (isMoving) {
    moveBody(body, speedPerSecond / TICKS_PER_SECOND, map);
  }
}

/** Tries each direction by itself, so players slide along walls instead of sticking to them. */
function moveBody(body: PlayerBody, distance: number, map: TileGrid): void {
  const x = body.x + body.headingX * distance;
  if (!isBlocked(map, x, body.y)) body.x = x;
  const y = body.y + body.headingY * distance;
  if (!isBlocked(map, body.x, y)) body.y = y;
}

export function isBlocked(map: TileGrid, x: number, y: number): boolean {
  const reach = player.bodyRadius;
  return (
    blocksMoving(tileAtPoint(map, x - reach, y - reach)) ||
    blocksMoving(tileAtPoint(map, x + reach, y - reach)) ||
    blocksMoving(tileAtPoint(map, x - reach, y + reach)) ||
    blocksMoving(tileAtPoint(map, x + reach, y + reach))
  );
}
