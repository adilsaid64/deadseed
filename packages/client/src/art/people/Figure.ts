import type { GameObjects } from "phaser";

/** How someone is drawn in one stance. */
export interface Figure {
  /** Under them, and never turns: a shadow, or ripples. */
  readonly below: GameObjects.Image | GameObjects.Container;
  /** Turns to face the way they do. */
  readonly turning: GameObjects.Container;
  move(distance: number, elapsedMs: number): void;
}
