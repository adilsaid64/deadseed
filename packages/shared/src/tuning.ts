import { Condition, Gun, ZombieKind } from "./kinds.ts";

/** Numbers that shape how the game plays. Distances are in world pixels, angles in radians. */

/** How often the rules move forward, on the server and in the browser's prediction. */
export const TICKS_PER_SECOND = 30;

export const match = {
  mostPlayers: 12,
} as const;

export const world = {
  /** Tiles along each side of the map. */
  sizeInTiles: 64,
  tileSize: 40,
  /** Water this close to land is shallow enough to walk in. It is drawn as sand, roughly. */
  shoreWidth: 18,
} as const;

export const player = {
  mostHealth: 100,
  /** The biggest number a browser may send for each part of the way to move. */
  finestMove: 100,
  /** Half the width of the box used for bumping into walls. Zombies use it too. */
  bodyRadius: 10.4,
  /** How far the body reaches when checking whether any of it can be seen. */
  visibleRadius: 13,
  /** Fast enough to feel instant, slow enough that a script can't spin to see all round. */
  turnPerSecond: Math.PI * 4,
  conditions: {
    [Condition.Up]: { canAct: true },
    [Condition.Dead]: { canAct: false },
  },
  stances: {
    walking: {
      speedPerSecond: 182,
      canDash: true,
      canShoot: true,
      /** A torch: 110 degrees in total, so half that each side of where the player faces. */
      sight: { range: 640, halfAngle: (55 * Math.PI) / 180 },
    },
    swimming: {
      speedPerSecond: 95,
      canDash: false,
      canShoot: false,
      /** Torches don't work in water. Only what is close, but all the way round. */
      sight: { range: 150, halfAngle: Math.PI },
    },
  },
  /** Anything this close is noticed whichever way the player faces. */
  noticesWithin: 74,
} as const;

export const dash = {
  speedPerSecond: 620,
  /** About 0.17 seconds. */
  lengthInTicks: 5,
  /** 1.6 seconds, counted from the start of the dash. */
  cooldownInTicks: 48,
} as const;

/** How much each one hurts is a secret, kept in the server's tuning. */
export const guns = {
  [Gun.Pistol]: {
    /** About 0.23 seconds. */
    ticksBetweenShots: 7,
    range: 700,
  },
} as const satisfies Record<Gun, object>;

/** Only what browsers need for drawing. How they behave is a secret, kept in the server's tuning. */
export const zombies = {
  [ZombieKind.Walker]: { hitRadius: 15 },
} as const satisfies Record<ZombieKind, object>;
