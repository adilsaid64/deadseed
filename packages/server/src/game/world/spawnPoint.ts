import { type Point, type TileGrid, tuning } from "@deadseed/shared";

const RING_RADIUS = 90;
/** Each player starts this many places round from the last, so early ones aren't side by side. */
const PLACES_APART = 5;
/** Less than the gap between two places next to each other. */
const ROOM_FOR_ONE = 30;

/** Players start in a ring around the town square, which every map keeps clear. */
export function spawnPoint(map: TileGrid, playerNumber: number): Point {
  const middle = (map.size / 2) * tuning.world.tileSize;
  const angle = playerNumber * ((Math.PI * 2) / tuning.match.mostPlayers) * PLACES_APART;
  return { x: middle + Math.cos(angle) * RING_RADIUS, y: middle + Math.sin(angle) * RING_RADIUS };
}

interface Surroundings {
  readonly people: readonly Point[];
  readonly dangers: readonly Point[];
}

/** The starting place furthest from anything dangerous, and not on top of anyone. */
export function safestSpawnPoint(map: TileGrid, { people, dangers }: Surroundings): Point {
  const all = Array.from({ length: tuning.match.mostPlayers }, (_, place) =>
    spawnPoint(map, place),
  );
  const free = all.filter((place) => distanceToNearest(place, people) > ROOM_FOR_ONE);
  return (free.length > 0 ? free : all).reduce((best, next) =>
    distanceToNearest(next, dangers) > distanceToNearest(best, dangers) ? next : best,
  );
}

function distanceToNearest({ x, y }: Point, others: readonly Point[]): number {
  return Math.min(...others.map((other) => Math.hypot(other.x - x, other.y - y)));
}
