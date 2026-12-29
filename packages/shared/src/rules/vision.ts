import { player, vision, world } from "../tuning.ts";
import { blocksSight, type TileGrid, tileAt } from "../world/tiles.ts";
import { angleBetween } from "./movement.ts";

export interface Viewer {
  readonly x: number;
  readonly y: number;
  readonly aim: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

interface Margin {
  readonly distance: number;
  readonly angle: number;
}

const NO_MARGIN: Margin = { distance: 0, angle: 0 };

/** Whether a viewer can see any part of another player. */
export function canSee(
  viewer: Viewer,
  target: Point,
  map: TileGrid,
  margin: Margin = NO_MARGIN,
): boolean {
  const acrossX = target.x - viewer.x;
  const acrossY = target.y - viewer.y;
  const distance = Math.hypot(acrossX, acrossY);
  const reach = player.visibleRadius + margin.distance;
  if (distance > vision.range + reach) return false;
  if (distance <= reach) return true;

  const isNearby = distance <= vision.nearbyRange + reach;
  if (!isNearby) {
    const widthInView = Math.asin(reach / distance);
    const offCentre = Math.abs(angleBetween(viewer.aim, Math.atan2(acrossY, acrossX)));
    if (offCentre > vision.halfAngle + margin.angle + widthInView) return false;
  }

  // Look at the middle and both shoulders, so someone half behind a wall still shows.
  const sideX = (-acrossY / distance) * reach;
  const sideY = (acrossX / distance) * reach;
  return (
    hasClearLine(map, viewer, target) ||
    hasClearLine(map, viewer, { x: target.x + sideX, y: target.y + sideY }) ||
    hasClearLine(map, viewer, { x: target.x - sideX, y: target.y - sideY })
  );
}

/** Whether nothing blocks sight between two points. */
export function hasClearLine(map: TileGrid, from: Point, to: Point): boolean {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (distance === 0) return true;
  const angleX = (to.x - from.x) / distance;
  const angleY = (to.y - from.y) / distance;
  return sightDistance(map, from, angleX, angleY, distance) >= distance;
}

/**
 * How far a straight look goes before a wall or tree stops it. Steps exactly from tile to tile, so
 * it never skips a corner. The direction must have a length of 1.
 */
export function sightDistance(
  map: TileGrid,
  from: Point,
  directionX: number,
  directionY: number,
  furthest: number,
): number {
  const { tileSize } = world;
  let tileX = Math.floor(from.x / tileSize);
  let tileY = Math.floor(from.y / tileSize);
  const stepX = Math.sign(directionX);
  const stepY = Math.sign(directionY);
  const perTileX = stepX === 0 ? Infinity : tileSize / Math.abs(directionX);
  const perTileY = stepY === 0 ? Infinity : tileSize / Math.abs(directionY);
  let nextX =
    stepX === 0 ? Infinity : ((tileX + (stepX > 0 ? 1 : 0)) * tileSize - from.x) / directionX;
  let nextY =
    stepY === 0 ? Infinity : ((tileY + (stepY > 0 ? 1 : 0)) * tileSize - from.y) / directionY;

  for (;;) {
    const travelled = Math.min(nextX, nextY);
    if (travelled >= furthest) return furthest;
    if (nextX < nextY) {
      tileX += stepX;
      nextX += perTileX;
    } else {
      tileY += stepY;
      nextY += perTileY;
    }
    if (blocksSight(tileAt(map, tileX, tileY))) return travelled;
  }
}
