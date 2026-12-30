import {
  type GameMap,
  isBlocked,
  type Point,
  type Random,
  slide,
  turnTowards,
  type Viewer,
} from "@deadseed/shared";

const SPEED_PER_MS = 0.03;
const TURN_PER_MS = 0.0022;
/** How near and far from the survivor they stay. */
const NEAREST = 170;
const FURTHEST = 430;
/** How far round the survivor they go before choosing somewhere new, in radians. */
const WANDER = 0.9;
const CLOSE_ENOUGH = 12;
/** Slower than this share of their speed means something is in the way. */
const STUCK = 0.3;

/**
 * A zombie behind the menu. It wanders round the survivor, and creeps closer while the torch is on
 * it. Real zombies are the server's, and their rules never reach a browser.
 */
export class Lurker {
  readonly #map: GameMap;
  readonly #survivor: Point;
  readonly #random: Random;
  readonly #position: { x: number; y: number };
  #aim: number;
  #goal: Point;

  constructor(map: GameMap, survivor: Point, angle: number, random: Random) {
    this.#map = map;
    this.#survivor = survivor;
    this.#random = random;
    this.#position = { ...this.#openSpotNear(angle) };
    this.#aim = angle;
    this.#goal = this.#somewhereNew();
  }

  get place(): Viewer {
    return { ...this.#position, aim: this.#aim };
  }

  move(isLit: boolean, elapsedMs: number): void {
    const goal = isLit ? this.#survivor : this.#goal;
    const { x, y } = this.#position;
    const wanted = Math.atan2(goal.y - y, goal.x - x);
    this.#aim = turnTowards(this.#aim, wanted, TURN_PER_MS * elapsedMs);
    if (isLit && this.#distanceTo(this.#survivor) < NEAREST) return;

    const step = SPEED_PER_MS * elapsedMs;
    slide(this.#position, Math.cos(this.#aim) * step, Math.sin(this.#aim) * step, this.#map);
    const isStuck = this.#distanceTo({ x, y }) < step * STUCK;
    if (isStuck || this.#distanceTo(this.#goal) < CLOSE_ENOUGH) this.#goal = this.#somewhereNew();
  }

  #distanceTo({ x, y }: Point): number {
    return Math.hypot(x - this.#position.x, y - this.#position.y);
  }

  #somewhereNew(): Point {
    const { x, y } = this.#position;
    return this.#openSpotNear(Math.atan2(y - this.#survivor.y, x - this.#survivor.x));
  }

  /** Looks further round each time it lands on a tree or a wall. */
  #openSpotNear(angle: number): Point {
    for (let spread = WANDER; ; spread += WANDER / 4) {
      const direction = angle + (this.#random() * 2 - 1) * spread;
      const distance = NEAREST + this.#random() * (FURTHEST - NEAREST);
      const x = this.#survivor.x + Math.cos(direction) * distance;
      const y = this.#survivor.y + Math.sin(direction) * distance;
      if (!isBlocked(this.#map, x, y)) return { x, y };
    }
  }
}
