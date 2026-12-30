import type { Point } from "../geometry.ts";
import { dash, player, TICKS_PER_SECOND, world } from "../tuning.ts";
import { type Area, contains } from "../world/map.ts";
import { blocksMoving, Tile, type TileGrid, tileAt } from "../world/tiles.ts";
import type { PlayerBody, PlayerInput } from "./player.ts";
import type { StanceRules } from "./stance.ts";

/** Walks, swims or dashes. */
export function move(
  body: PlayerBody,
  input: PlayerInput,
  stance: StanceRules,
  map: TileGrid,
  home: Area | undefined,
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
    moveBody(body, dash.speedPerSecond / TICKS_PER_SECOND, map, home);
  } else if (isMoving) {
    moveBody(body, stance.speedPerSecond / TICKS_PER_SECOND, map, home);
  }
}

export function isDashReady(
  body: Pick<PlayerBody, "dashCooldownTicks">,
  stance: StanceRules,
): boolean {
  return stance.canDash && body.dashCooldownTicks === 0;
}

function moveBody(body: PlayerBody, distance: number, map: TileGrid, home: Area | undefined): void {
  slide(body, body.headingX * distance, body.headingY * distance, map, home);
}

/** Tries each direction by itself, so people slide along walls instead of sticking to them. */
export function slide(
  position: { -readonly [Side in keyof Point]: number },
  across: number,
  down: number,
  map: TileGrid,
  home?: Area,
): void {
  const x = position.x + across;
  if (!isBlocked(map, x, position.y, home)) position.x = x;
  const y = position.y + down;
  if (!isBlocked(map, position.x, y, home)) position.y = y;
}

/** The doors of someone's own base never stop them. */
export function isBlocked(map: TileGrid, x: number, y: number, home?: Area): boolean {
  const reach = player.bodyRadius;
  const stops = (cornerX: number, cornerY: number): boolean => {
    const tileX = Math.floor(cornerX / world.tileSize);
    const tileY = Math.floor(cornerY / world.tileSize);
    const tile = tileAt(map, tileX, tileY);
    const isOwnDoor = tile === Tile.Door && home !== undefined && contains(home, tileX, tileY);
    return blocksMoving(tile) && !isOwnDoor;
  };
  return (
    stops(x - reach, y - reach) ||
    stops(x + reach, y - reach) ||
    stops(x - reach, y + reach) ||
    stops(x + reach, y + reach)
  );
}
