import type { Point } from "@deadseed/shared";
import type { Cameras } from "phaser";

/** Higher catches up with the player sooner. */
const CATCH_UP_PER_MS = 0.009;
/** Any further behind than this, and it jumps there instead. */
const FURTHEST_BEHIND = 700;
/** Big and small windows show about the same amount of the world, within these limits. */
const ZOOM = { least: 0.62, most: 1.7, windowSizeForNormal: 800 };

/** Glides after the player, looking a little ahead. */
export class FollowCamera {
  readonly #camera: Cameras.Scene2D.Camera;
  readonly #closeness: () => number;

  /** Closeness is how much closer than usual to be, for players who want to choose. */
  constructor(
    camera: Cameras.Scene2D.Camera,
    worldWidth: number,
    closeness: () => number = () => 1,
  ) {
    this.#camera = camera;
    this.#closeness = closeness;
    camera.setBounds(0, 0, worldWidth, worldWidth);
  }

  jumpTo(target: Point, lookAhead: Point): void {
    this.#moveTowards(target, lookAhead, 1);
  }

  follow(target: Point, lookAhead: Point, elapsedMs: number): void {
    const { x, y } = this.#camera.midPoint;
    const isFar = Math.hypot(target.x - x, target.y - y) > FURTHEST_BEHIND;
    this.#moveTowards(target, lookAhead, isFar ? 1 : 1 - Math.exp(-elapsedMs * CATCH_UP_PER_MS));
  }

  /** Where a place in the world is being shown. */
  onPage({ x, y }: Point): Point {
    const { worldView, zoom } = this.#camera;
    return { x: (x - worldView.x) * zoom, y: (y - worldView.y) * zoom };
  }

  #moveTowards(target: Point, lookAhead: Point, share: number): void {
    const camera = this.#camera;
    const { width, height, midPoint } = camera;
    const zoom = Math.sqrt(width * height) / ZOOM.windowSizeForNormal;
    camera.setZoom(Math.max(ZOOM.least, Math.min(ZOOM.most, zoom)) * this.#closeness());
    const lookX = lookAhead.x / camera.zoom;
    const lookY = lookAhead.y / camera.zoom;
    camera.centerOn(
      midPoint.x + (target.x + lookX - midPoint.x) * share,
      midPoint.y + (target.y + lookY - midPoint.y) * share,
    );
  }
}
