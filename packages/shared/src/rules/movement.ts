import { dash, player, TICKS_PER_SECOND } from "../tuning.ts";
import { blocksWalking, type TileGrid, tileAtPoint } from "../world/tiles.ts";

export interface PlayerBody {
  x: number;
  y: number;
  /** Which way the player faces. */
  aim: number;
  /** The last direction walked, which is the way a dash goes. */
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
  const isWalking = length > 0;
  if (isWalking && body.dashTicksLeft === 0) {
    body.headingX = input.moveX / length;
    body.headingY = input.moveY / length;
  }

  if (body.dashCooldownTicks > 0) body.dashCooldownTicks--;
  if (input.dash && body.dashCooldownTicks === 0) {
    body.dashTicksLeft = dash.lengthInTicks;
    body.dashCooldownTicks = dash.cooldownInTicks;
  }

  if (body.dashTicksLeft > 0) {
    body.dashTicksLeft--;
    moveBody(body, dash.speedPerSecond / TICKS_PER_SECOND, map);
  } else if (isWalking) {
    moveBody(body, player.speedPerSecond / TICKS_PER_SECOND, map);
  }
}

/** The shortest way round from one angle to another, from -π to π. */
export function angleBetween(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2);
  if (turn > Math.PI) return turn - Math.PI * 2;
  if (turn < -Math.PI) return turn + Math.PI * 2;
  return turn;
}

/** Turns the short way round, by no more than the most allowed. */
export function turnTowards(from: number, to: number, most: number): number {
  const turn = Math.max(-most, Math.min(most, angleBetween(from, to)));
  return angleBetween(0, from + turn);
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
    blocksWalking(tileAtPoint(map, x - reach, y - reach)) ||
    blocksWalking(tileAtPoint(map, x + reach, y - reach)) ||
    blocksWalking(tileAtPoint(map, x - reach, y + reach)) ||
    blocksWalking(tileAtPoint(map, x + reach, y + reach))
  );
}
