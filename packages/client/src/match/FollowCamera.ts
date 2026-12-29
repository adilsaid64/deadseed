import type { Point } from "@deadseed/shared";
import type { Cameras } from "phaser";

/** How far towards the mouse the camera looks ahead. */
const LOOK_AHEAD = 0.12;
/** Higher catches up with the player sooner. */
const CATCH_UP_PER_MS = 0.009;
/** Big and small windows show about the same amount of the world, within these limits. */
const ZOOM = { least: 0.62, most: 1.7, windowSizeForNormal: 800 };

/** Glides after the player, looking a little towards the mouse. */
export class FollowCamera {
  readonly #camera: Cameras.Scene2D.Camera;

  constructor(camera: Cameras.Scene2D.Camera, worldWidth: number) {
    this.#camera = camera;
    camera.setBounds(0, 0, worldWidth, worldWidth);
  }

  jumpTo(target: Point, mouse: Point): void {
    this.#moveTowards(target, mouse, 1);
  }

  follow(target: Point, mouse: Point, elapsedMs: number): void {
    this.#moveTowards(target, mouse, 1 - Math.exp(-elapsedMs * CATCH_UP_PER_MS));
  }

  #moveTowards(target: Point, mouse: Point, share: number): void {
    const camera = this.#camera;
    const { width, height, midPoint } = camera;
    const zoom = Math.sqrt(width * height) / ZOOM.windowSizeForNormal;
    camera.setZoom(Math.max(ZOOM.least, Math.min(ZOOM.most, zoom)));
    const lookX = ((mouse.x - width / 2) / camera.zoom) * LOOK_AHEAD;
    const lookY = ((mouse.y - height / 2) / camera.zoom) * LOOK_AHEAD;
    camera.centerOn(
      midPoint.x + (target.x + lookX - midPoint.x) * share,
      midPoint.y + (target.y + lookY - midPoint.y) * share,
    );
  }
}
