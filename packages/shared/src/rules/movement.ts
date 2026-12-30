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
  openDoors: readonly Area[],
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
    moveBody(body, dash.speedPerSecond / TICKS_PER_SECOND, map, openDoors);
  } else if (isMoving) {
    moveBody(body, stance.speedPerSecond / TICKS_PER_SECOND, map, openDoors);
  }
}

export function isDashReady(
  body: Pick<PlayerBody, "dashCooldownTicks">,
  stance: StanceRules,
): boolean {
  return stance.canDash && body.dashCooldownTicks === 0;
}

function moveBody(
  body: PlayerBody,
  distance: number,
  map: TileGrid,
  openDoors: readonly Area[],
): void {
  slide(body, body.headingX * distance, body.headingY * distance, map, openDoors);
}

/** Tries each direction by itself, so people slide along walls instead of sticking to them. */
export function slide(
  position: { -readonly [Side in keyof Point]: number },
  across: number,
  down: number,
  map: TileGrid,
  openDoors: readonly Area[] = [],
): void {
  const x = position.x + across;
  if (!isBlocked(map, x, position.y, openDoors)) position.x = x;
  const y = position.y + down;
  if (!isBlocked(map, position.x, y, openDoors)) position.y = y;
}

/** Doors that open for someone never stop them. */
export function isBlocked(
  map: TileGrid,
  x: number,
  y: number,
  openDoors: readonly Area[] = [],
): boolean {
  const reach = player.bodyRadius;
  const stops = (cornerX: number, cornerY: number): boolean => {
    const tileX = Math.floor(cornerX / world.tileSize);
    const tileY = Math.floor(cornerY / world.tileSize);
    const tile = tileAt(map, tileX, tileY);
    if (tile === Tile.Door && openDoors.some((door) => contains(door, tileX, tileY))) return false;
    return blocksMoving(tile);
  };
  return (
    stops(x - reach, y - reach) ||
    stops(x + reach, y - reach) ||
    stops(x - reach, y + reach) ||
    stops(x + reach, y + reach)
  );
}
