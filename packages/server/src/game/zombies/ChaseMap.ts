import { type GameMap, isBlocked, type Point, tuning } from "@deadseed/shared";
import { blocksForGood, distancesFrom } from "../world/distances.ts";

const { tileSize } = tuning.world;
const UNREACHABLE = -1;
/** Smaller than a wall is thick, so it can't step over one. */
const LOOK_EVERY = 8;

/**
 * The way to the nearest person from everywhere on the map, worked out once for all zombies. It goes
 * through shut doors, because zombies can break them down.
 */
export class ChaseMap {
  readonly #map: GameMap;
  #steps: Int32Array;

  constructor(map: GameMap) {
    this.#map = map;
    this.#steps = new Int32Array(map.tiles.length).fill(UNREACHABLE);
  }

  update(people: Iterable<Point>): void {
    const starts = new Set([...people].map(({ x, y }) => this.#indexAt(x, y)));
    this.#steps = distancesFrom(this.#map, starts, blocksForGood);
  }

  /** Walks or swims this many tiles to reach someone. -1 means there is no way. */
  stepsAt(index: number): number {
    return this.#steps[index] ?? UNREACHABLE;
  }

  /** The middle of the next tile on the way, or nothing if it is already there or there's no way. */
  nextStop({ x, y }: Point): Point | undefined {
    const tileX = Math.floor(x / tileSize);
    const tileY = Math.floor(y / tileSize);
    const canPass = (across: number, down: number): boolean =>
      this.#stepsAtTile(tileX + across, tileY + down) !== UNREACHABLE;
    let best = this.#stepsAtTile(tileX, tileY);
    let next: Point | undefined;
    for (let down = -1; down <= 1; down++) {
      for (let across = -1; across <= 1; across++) {
        const cutsCorner = across !== 0 && down !== 0 && !(canPass(across, 0) && canPass(0, down));
        const steps = this.#stepsAtTile(tileX + across, tileY + down);
        if (cutsCorner || steps === UNREACHABLE || steps >= best) continue;
        best = steps;
        next = middleOf(tileX + across, tileY + down);
      }
    }
    return next;
  }

  /** Whether a body fits all the way along a straight line. */
  isStraight(from: Point, to: Point): boolean {
    const looks = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / LOOK_EVERY);
    for (let look = 1; look < looks; look++) {
      const share = look / looks;
      const x = from.x + (to.x - from.x) * share;
      const y = from.y + (to.y - from.y) * share;
      if (isBlocked(this.#map, x, y)) return false;
    }
    return true;
  }

  #indexAt(x: number, y: number): number {
    return Math.floor(y / tileSize) * this.#map.size + Math.floor(x / tileSize);
  }

  #stepsAtTile(tileX: number, tileY: number): number {
    const { size } = this.#map;
    if (tileX < 0 || tileY < 0 || tileX >= size || tileY >= size) return UNREACHABLE;
    return this.stepsAt(tileY * size + tileX);
  }
}

export function middleOf(tileX: number, tileY: number): Point {
  return { x: (tileX + 0.5) * tileSize, y: (tileY + 0.5) * tileSize };
}
