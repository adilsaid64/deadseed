import type { PlayerInput, Point } from "@deadseed/shared";

/** One way of playing: a keyboard and mouse, or a touch screen. */
export interface Device {
  /** What to do this tick. Anything pressed since the last one counts once, however briefly. */
  read(): Omit<PlayerInput, "aim">;
  /** Which way to face, given where you are on the page. Nothing means stay as you are. */
  aimFrom(self: Point): number | undefined;
  /** How far the camera should look ahead of you, in page pixels. */
  lookAhead(): Point;
  /** Forgets everything being held down. */
  letGo(): void;
}
