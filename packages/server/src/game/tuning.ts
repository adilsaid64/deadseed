import { Gun, TICKS_PER_SECOND, ZombieKind } from "@deadseed/shared";

/** Numbers that only the server needs. Browsers never see these. Distances are in world pixels. */

export const fairness = {
  /** How many missed ticks a player may catch up on. More would let a cheat save up and jump. */
  catchUpTicks: 5,
  /**
   * Players are sent things slightly before they come into view, so they don't pop in late. Every
   * bit of this is something a cheat could see, so keep it small.
   */
  earlySend: { distance: 24, angle: (6 * Math.PI) / 180 },
} as const;

export const survival = {
  /** Several zombies biting at once shouldn't kill in an instant. */
  safeTicksAfterBite: 14,
  /** For now, the dead come back. Being brought back by a friend will replace this. */
  ticksDead: 5 * TICKS_PER_SECOND,
  safeTicksAfterReturning: 2 * TICKS_PER_SECOND,
} as const;

export const gunDamage: Readonly<Record<Gun, number>> = { [Gun.Pistol]: 19 };

export const zombieKinds = {
  [ZombieKind.Walker]: {
    health: 42,
    biteDamage: 10,
    ticksBetweenBites: 24,
    /** Much slower than people on land, but slightly faster in water. */
    speedPerSecond: { walking: 62, swimming: 105 },
  },
} as const satisfies Record<ZombieKind, object>;

export const horde = {
  mostAlive: 60,
  perPlayer: 5,
  ticksBetweenArrivals: 45,
  /** How many tiles they start from the nearest person, along the way they would walk. */
  arriveBetween: { nearest: 12, furthest: 40 },
  /** How often to work out the way to people again. All zombies share the answer. */
  ticksBetweenPaths: 6,
  /** Each one is this much faster or slower than its kind, at most. */
  speedVaries: 0.15,
  /** From here, one with a clear way goes straight for you. */
  chargesWithin: 150,
  /** How close its middle gets to yours. */
  stopsAt: 24,
  bitesWithin: 31,
  turnPerSecond: 8,
  /** Zombies closer together than this push each other apart. */
  personalSpace: 25,
  pushedBackByShot: 4,
  ticksBodiesLast: 8 * TICKS_PER_SECOND,
} as const;
