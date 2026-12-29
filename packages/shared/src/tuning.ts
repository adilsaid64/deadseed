/** Numbers that shape how the game plays. Distances are in world pixels, angles in radians. */

/** How often the rules move forward, on the server and in the browser's prediction. */
export const TICKS_PER_SECOND = 30;

export const world = {
  /** Tiles along each side of the map. */
  sizeInTiles: 64,
  tileSize: 40,
} as const;

export const player = {
  /** Half the width of the box used for bumping into walls. */
  bodyRadius: 10.4,
  /** How far the body reaches when checking whether any of it can be seen. */
  visibleRadius: 13,
  speedPerSecond: 182,
  /** Fast enough to feel instant, slow enough that a script can't spin to see all round. */
  turnPerSecond: Math.PI * 4,
} as const;

export const dash = {
  speedPerSecond: 620,
  /** About 0.17 seconds. */
  lengthInTicks: 5,
  /** 1.6 seconds, counted from the start of the dash. */
  cooldownInTicks: 48,
} as const;

export const vision = {
  /** 110 degrees in total, so half that each side of where the player faces. */
  halfAngle: (55 * Math.PI) / 180,
  range: 640,
  /** Anything this close is noticed whichever way the player faces. */
  nearbyRange: 74,
  /**
   * The server sends players slightly before they come into view, so they don't pop in late.
   * Every bit of this is something a cheat could see, so keep it small.
   */
  earlySend: { distance: 24, angle: (6 * Math.PI) / 180 },
} as const;
