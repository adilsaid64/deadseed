import type { Point } from "../geometry.ts";
import { dash, player, TICKS_PER_SECOND } from "../tuning.ts";
import { blocksMoving, type TileGrid, tileAtPoint } from "../world/tiles.ts";
import type { PlayerBody, PlayerInput } from "./player.ts";
import type { StanceRules } from "./stance.ts";

/** Walks, swims or dashes. */
export function move(
  body: PlayerBody,
  input: PlayerInput,
  stance: StanceRules,
  map: TileGrid,
): void {
  const length = Math.hypot(input.moveX, input.moveY);
  const isMoving = length > 0;
  if (isMoving && body.dashTicksLeft === 0) {
    body.headingX = input.moveX / length;
    body.headingY = input.moveY / length;
  }

  if (body.dashCooldownTicks > 0) body.dashCooldownTicks--;
  if (!stance.canDash) body.dashTicksLeft = 0;
  else if (input.dash && isDashReady(body, stance)) {
    body.dashTicksLeft = dash.lengthInTicks;
    body.dashCooldownTicks = dash.cooldownInTicks;
  }

  if (body.dashTicksLeft > 0) {
    body.dashTicksLeft--;
    moveBody(body, dash.speedPerSecond / TICKS_PER_SECOND, map);
  } else if (isMoving) {
    moveBody(body, stance.speedPerSecond / TICKS_PER_SECOND, map);
  }
}

export function isDashReady(
  body: Pick<PlayerBody, "dashCooldownTicks">,
  stance: StanceRules,
): boolean {
  return stance.canDash && body.dashCooldownTicks === 0;
}

function moveBody(body: PlayerBody, distance: number, map: TileGrid): void {
  slide(body, body.headingX * distance, body.headingY * distance, map);
}

/** Tries each direction by itself, so people slide along walls instead of sticking to them. */
export function slide(
  position: { -readonly [Side in keyof Point]: number },
  across: number,
  down: number,
  map: TileGrid,
): void {
  const x = position.x + across;
  if (!isBlocked(map, x, position.y)) position.x = x;
  const y = position.y + down;
  if (!isBlocked(map, position.x, y)) position.y = y;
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
