import type { Holdable } from "@deadseed/shared";
import type { GameObjects } from "phaser";

/** How someone is drawn in one posture. */
export interface Figure {
  /** Under them, and never turns: a shadow, or ripples. */
  readonly below: GameObjects.Image | GameObjects.Container;
  /** Turns to face the way they do. */
  readonly turning: GameObjects.Container;
  /** For those with their hands free to hold something. */
  hold?(item: Holdable): void;
  /** For those that move on their own. The distance is how far they went since the last frame. */
  move?(distance: number, elapsedMs: number): void;
}
