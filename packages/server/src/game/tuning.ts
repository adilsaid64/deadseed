import {
  AMMO,
  BuildingKind,
  type Gun,
  type Healer,
  Item,
  type RealItem,
  type Stance,
  TICKS_PER_SECOND,
  tuning,
  ZombieKind,
} from "@deadseed/shared";
import type { Range } from "./random.ts";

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
  /** From more bites, but not bullets. Several zombies at once shouldn't kill in an instant. */
  safeTicksAfterBite: 14,
  /** How long the dead wait to come back in a base of theirs. */
  ticksDead: 5 * TICKS_PER_SECOND,
  /** How long they wait if there is none they can use, before coming back at the edge of the map. */
  ticksDeadWithoutBase: 15 * TICKS_PER_SECOND,
  /** From everything, when they start or come back. */
  safeTicksAfterArriving: 2 * TICKS_PER_SECOND,
} as const;

/** For each pellet. */
export const gunDamage: Readonly<Record<Gun, number>> = {
  [Item.Pistol]: 19,
  [Item.Shotgun]: 12,
  [Item.Rifle]: 22,
  [Item.SubmachineGun]: 14,
};

/** People take this much of what a zombie would, so a fight lasts long enough to get away. */
export const damageShareToPeople = 0.5;

/** How much health each one gives back. */
export const healing: Readonly<Record<Healer, number>> = {
  [Item.Medkit]: 60,
};

export const loot = {
  /** Things that come back do so after this, once nobody is looking. */
  ticksToRefill: 90 * TICKS_PER_SECOND,
  /** How far things land from whoever dropped them. */
  dropsWithin: 26,
  /** How close someone's middle has to come to ammo to collect it: about where they touch. */
  collectsWithin: 30,
} as const;

/** How each item lies around in buildings. Things that get used up come back. */
export const finds: Readonly<Record<RealItem, { count: number; comesBack: boolean }>> = {
  [Item.Pistol]: { count: 1, comesBack: false },
  [Item.Shotgun]: { count: 1, comesBack: false },
  [Item.Rifle]: { count: 1, comesBack: false },
  [Item.SubmachineGun]: { count: 1, comesBack: false },
  [Item.Medkit]: { count: 1, comesBack: true },
  [Item.LightRounds]: { count: 30, comesBack: true },
  [Item.HeavyRounds]: { count: 20, comesBack: true },
  [Item.Shells]: { count: 8, comesBack: true },
};

/** What can be found in one kind of building. */
interface Stock {
  /** Always there, so it is worth going to look. */
  readonly mustHave: readonly RealItem[];
  /** The rest is picked from these. Being here more than once makes one more common. */
  readonly mayHave: readonly RealItem[];
  /** How many more, at least and at most. */
  readonly extra: Range;
}

/** Every kind must be here, or it is a type error. */
export const stocks: Readonly<Record<BuildingKind, Stock>> = {
  [BuildingKind.Hospital]: {
    mustHave: [Item.Medkit, Item.Medkit, Item.Medkit],
    mayHave: [Item.Medkit, Item.LightRounds],
    extra: [0, 2],
  },
  [BuildingKind.Armoury]: {
    mustHave: [Item.Shotgun, Item.Rifle, Item.SubmachineGun, ...AMMO],
    mayHave: [Item.Shotgun, Item.Rifle, Item.SubmachineGun, ...AMMO],
    extra: [0, 2],
  },
  [BuildingKind.Garage]: {
    mustHave: [Item.Shotgun, Item.Shells],
    mayHave: [...AMMO, Item.Medkit],
    extra: [1, 2],
  },
  [BuildingKind.RadioTower]: {
    mustHave: [Item.Rifle, Item.HeavyRounds],
    mayHave: [...AMMO, Item.Medkit],
    extra: [0, 2],
  },
  [BuildingKind.House]: {
    mustHave: [],
    mayHave: [...AMMO, Item.Medkit, Item.Shotgun, Item.SubmachineGun],
    extra: [1, 3],
  },
  [BuildingKind.Shop]: {
    mustHave: [Item.LightRounds, Item.Shells],
    mayHave: [...AMMO, Item.Medkit],
    extra: [0, 2],
  },
  [BuildingKind.Warehouse]: {
    mustHave: [Item.LightRounds, Item.HeavyRounds],
    mayHave: [...AMMO, Item.Rifle, Item.Medkit],
    extra: [0, 2],
  },
};

interface ZombieRules {
  readonly health: number;
  readonly biteDamage: number;
  readonly ticksBetweenBites: number;
  readonly speedPerSecond: Readonly<Record<Stance, number>>;
  readonly doorDamage: number;
  /** One in a wave goes after anyone this many tiles away, instead of its base. */
  readonly distractedWithin: number;
}

export const zombieKinds = {
  [ZombieKind.Walker]: {
    health: 42,
    biteDamage: 10,
    ticksBetweenBites: 24,
    /** Much slower than people on land, but slightly faster in water. */
    speedPerSecond: { walking: 62, swimming: 105 },
    doorDamage: 10,
    distractedWithin: 8,
  },
  /** Weak, but only just slower than people, so walking away from it doesn't work for long. */
  [ZombieKind.Runner]: {
    health: 36,
    biteDamage: 8,
    ticksBetweenBites: 20,
    speedPerSecond: { walking: 160, swimming: 105 },
    doorDamage: 8,
    distractedWithin: 10,
  },
  /** Slow, and hard to kill. One does as much to a door as one person can repair. */
  [ZombieKind.Brute]: {
    health: 300,
    biteDamage: 24,
    ticksBetweenBites: 40,
    speedPerSecond: { walking: 54, swimming: 80 },
    doorDamage: 160,
    distractedWithin: 2,
  },
} as const satisfies Record<ZombieKind, ZombieRules>;

export const doors = {
  /** A pistol needs over a minute. Other guns are faster, but nobody can carry enough rounds. */
  health: 6000,
  /** However many are at it. About as fast as one and a half pistols can undo. */
  repairedPerTick: 4,
  /** How far ahead of someone one of their doors opens, while they walk towards it. */
  opensAhead: 24,
  /** Stops one flickering when someone's messages arrive unevenly. */
  staysOpenForTicks: 8,
  /** What a broken one comes back with once its base is saved: a quarter. The rest needs repairing. */
  healthOnceSaved: 1500,
  /** An enemy this close to a base is still attacking it. */
  attackDistance: 5 * tuning.world.tileSize,
} as const;

export const conquest = {
  /** How long a match lasts, unless someone takes every base first. */
  secondsLong: 10 * 60,
  /** How long people wait for the host to start it. After that it starts by itself. */
  longestWaitSeconds: 60,
  /** With less than this left, nobody new is sent there. */
  leastSecondsToJoin: 2 * 60,
  /** How long a squad has to have a base to itself to take it. */
  ticksToTake: 10 * TICKS_PER_SECOND,
  /** Longer for zombies, so there is time to get back. */
  ticksForHordeToTake: 20 * TICKS_PER_SECOND,
  /** Nothing for the first, so staying at home earns nothing. */
  pointsPerSecond: (bases: number): number => Math.max(0, bases - 1),
  /** Much less than a base earns, or people would hunt each other instead. */
  pointsPerKill: 5,
  /** For still having the base once a whole wave is dead, or it would pay to ignore them. */
  pointsPerWave: 50,
} as const;

/** The zombies asleep in every base that nobody holds. */
export const nests = {
  startWith: 16,
  /** Those left grow each time a base is taken, so the last is always the hardest. */
  growBy: 8,
  /** Zombies take bases back, so without this they would never stop growing. */
  most: 32,
  /** One in this many is a runner. */
  runnerEvery: 2,
} as const;

/** Zombies that go for a base of whoever is in front. */
export const waves = {
  firstAfter: 90 * TICKS_PER_SECOND,
  ticksBetween: 90 * TICKS_PER_SECOND,
  /** The squad there is warned this long before. Enough to cross the map. */
  warning: 20 * TICKS_PER_SECOND,
  /** How many come. Being further in front, or having more people, brings more. */
  size: { startWith: 6, perWave: 2, perExtraBase: 2, perExtraPerson: 3, most: 40 },
  /** One in this many. A small wave has no brutes. */
  runnerEvery: 3,
  bruteEvery: 8,
  /** How many tiles they start from the base, along the way they walk. */
  arriveBetween: { nearest: 15, furthest: 30 },
} as const;

export const horde = {
  /** Not counting those asleep in nests. */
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
  /** Measured from its edge, so big ones reach further. */
  bitesWithin: 16,
  turnPerSecond: 8,
  /** They push each other apart when closer than this share of both their widths. */
  personalSpace: 5 / 6,
  /** Gentler than any of them walks, or a few would wedge each other in a narrow gap for ever. */
  jostlePerSecond: 18,
  /** They can squeeze to this share of their space. Any closer, and they are pushed hard. */
  squeezesTo: 0.7,
  pushedBackByShot: 4,
  ticksBodiesLast: 8 * TICKS_PER_SECOND,
} as const;
