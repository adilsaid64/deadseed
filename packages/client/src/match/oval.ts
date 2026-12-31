import type { Point } from "@deadseed/shared";

/** The biggest oval that fits in a box. */
export interface Oval {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Pulls a point that is outside straight in towards the middle, to the edge. */
export function keepInside({ left, top, width, height }: Oval, { x, y }: Point): Point {
  const middle = { x: left + width / 2, y: top + height / 2 };
  const away = { x: x - middle.x, y: y - middle.y };
  // 1 is on the edge.
  const distance = Math.hypot(away.x / (width / 2), away.y / (height / 2));
  if (distance <= 1) return { x, y };
  return { x: middle.x + away.x / distance, y: middle.y + away.y / distance };
}
