import { type Ammo, type BagItem, Condition, Item, LANDMARKS, ZombieKind } from "./kinds.ts";

/** Numbers that shape how the game plays. Distances are in world pixels, angles in radians. */

/** How often the rules move forward, on the server and in the browser's prediction. */
export const TICKS_PER_SECOND = 30;

/** One for each base. */
const squads = LANDMARKS.length;
const squadSize = 3;
export const match = { squads, squadSize, mostPlayers: squads * squadSize } as const;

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
  /** How close to their middle a shot has to pass. */
  hitRadius: 13,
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
      canUseItems: true,
      /** A torch: 110 degrees in total, so half that each side of where the player faces. */
      sight: { range: 640, halfAngle: (55 * Math.PI) / 180 },
    },
    swimming: {
      speedPerSecond: 95,
      canDash: false,
      /** They can still pick up and drop, or whatever sank with someone would be lost. */
      canUseItems: false,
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

export const bag = {
  /** Everything takes up one. Ammo isn't kept in here. */
  places: 5,
  /** How close something on the ground has to be to pick it up. */
  reach: 52,
} as const;

/** The most of each that someone can carry. */
export const pouch: Readonly<Record<Ammo, number>> = {
  [Item.LightRounds]: 120,
  [Item.HeavyRounds]: 60,
  [Item.Shells]: 24,
};

/** How close someone has to be to a door of their base to repair it. */
export const door = { repairsWithin: 70 } as const;

/** What using an item does, and the numbers that needs. */
type ItemRules =
  | {
      readonly use: "shoot";
      readonly ticksBetweenShots: number;
      readonly range: number;
      /** What it fires. With none, it never runs out. */
      readonly ammo: Ammo | undefined;
      /** Each one flies separately, spread evenly across this angle. */
      readonly pellets: number;
      readonly spread: number;
    }
  | {
      readonly use: "heal";
      /** How long it takes, if nothing bites you. */
      readonly ticksToUse: number;
    };

/**
 * Everything that goes in a bag must be here and say what it does. How much each one hurts or heals is a secret, kept
 * in the server's tuning.
 */
export const items = {
  /** Weak, but it never runs out, so nobody is ever helpless. */
  [Item.Pistol]: {
    use: "shoot",
    /** About 0.23 seconds. */
    ticksBetweenShots: 7,
    range: 700,
    ammo: undefined,
    pellets: 1,
    spread: 0,
  },
  /** Clears whatever is right in front of you, slowly. */
  [Item.Shotgun]: {
    use: "shoot",
    ticksBetweenShots: 24,
    range: 300,
    ammo: Item.Shells,
    pellets: 7,
    spread: (24 * Math.PI) / 180,
  },
  [Item.Rifle]: {
    use: "shoot",
    ticksBetweenShots: 4,
    range: 900,
    ammo: Item.HeavyRounds,
    pellets: 1,
    spread: 0,
  },
  /** Faster than the rifle, but weaker and shorter. */
  [Item.SubmachineGun]: {
    use: "shoot",
    ticksBetweenShots: 3,
    range: 480,
    ammo: Item.LightRounds,
    pellets: 1,
    spread: 0,
  },
  [Item.Medkit]: { use: "heal", ticksToUse: 2 * TICKS_PER_SECOND },
} as const satisfies Record<BagItem, ItemRules>;

/** Only what browsers need for drawing. How they behave is a secret, kept in the server's tuning. */
export const zombies = {
  [ZombieKind.Walker]: { hitRadius: 15 },
  [ZombieKind.Runner]: { hitRadius: 14 },
  [ZombieKind.Brute]: { hitRadius: 22 },
} as const satisfies Record<ZombieKind, object>;
