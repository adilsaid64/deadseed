import { type Point, type TileGrid, tuning } from "@deadseed/shared";

const RING_RADIUS = 90;
/** Each player starts this many places round from the last, so early ones aren't side by side. */
const PLACES_APART = 5;

/** Players start in a ring around the town square, which every map keeps clear. */
export function spawnPoint(map: TileGrid, playerNumber: number): Point {
  const middle = (map.size / 2) * tuning.world.tileSize;
  const angle = playerNumber * ((Math.PI * 2) / tuning.match.mostPlayers) * PLACES_APART;
  return { x: middle + Math.cos(angle) * RING_RADIUS, y: middle + Math.sin(angle) * RING_RADIUS };
}
