/**
 * Everything here is sent as a number. What each one can do is in the tuning, here and on the server.
 * Adding one here without filling those in is an error, so nothing gets forgotten.
 */

/** Everything that can be carried or lie on the ground. Nothing is an empty place in a bag. */
export const Item = {
  Nothing: 0,
  Pistol: 1,
  Shotgun: 2,
  Rifle: 3,
  SubmachineGun: 4,
  Medkit: 5,
  LightRounds: 6,
  HeavyRounds: 7,
  Shells: 8,
} as const;
export type Item = (typeof Item)[keyof typeof Item];
export type RealItem = Exclude<Item, typeof Item.Nothing>;

/** These go in a pouch, never in a bag. In the order they are shown. */
export const AMMO = [Item.LightRounds, Item.HeavyRounds, Item.Shells] as const;
export type Ammo = (typeof AMMO)[number];
export type BagItem = Exclude<RealItem, Ammo>;
/** What can be in someone's hands, or in one place in their bag. */
export type Holdable = BagItem | typeof Item.Nothing;

export function isAmmo(item: Item): item is Ammo {
  return (AMMO as readonly Item[]).includes(item);
}

export const ZombieKind = { Walker: 0, Runner: 1, Brute: 2 } as const;
export type ZombieKind = (typeof ZombieKind)[keyof typeof ZombieKind];

/**
 * Everyone waits together until the match starts. After that, anyone else goes straight in, until it
 * is over and everything stops.
 */
export const Phase = { Waiting: 0, Playing: 1, Over: 2 } as const;
export type Phase = (typeof Phase)[keyof typeof Phase];

/** What state someone is in, whether a person or a zombie. */
export const Condition = { Up: 0, Dead: 1 } as const;
export type Condition = (typeof Condition)[keyof typeof Condition];

export const BuildingKind = {
  Hospital: 0,
  Armoury: 1,
  Garage: 2,
  RadioTower: 3,
  House: 4,
  Shop: 5,
  Warehouse: 6,
} as const;
export type BuildingKind = (typeof BuildingKind)[keyof typeof BuildingKind];

/**
 * Every map has one of each of these, and each is a squad's base. Adding one without a sign and a
 * purpose is an error.
 */
export const LANDMARKS = [
  BuildingKind.Hospital,
  BuildingKind.Armoury,
  BuildingKind.Garage,
  BuildingKind.RadioTower,
] as const;
export type Landmark = (typeof LANDMARKS)[number];

export function isLandmark(kind: BuildingKind): kind is Landmark {
  return (LANDMARKS as readonly BuildingKind[]).includes(kind);
}

export const FurnitureKind = {
  Bed: 0,
  Sofa: 1,
  Table: 2,
  Wardrobe: 3,
  Shelf: 4,
  Counter: 5,
  Crate: 6,
  Desk: 7,
  GunRack: 8,
  Locker: 9,
  Car: 10,
  Workbench: 11,
  Tyres: 12,
  Mast: 13,
  Planter: 14,
  Barrier: 15,
} as const;
export type FurnitureKind = (typeof FurnitureKind)[keyof typeof FurnitureKind];

/** Which way furniture faces, as quarter turns clockwise. */
export const Facing = { Down: 0, Left: 1, Up: 2, Right: 3 } as const;
export type Facing = (typeof Facing)[keyof typeof Facing];

/** Whether its width on the map is really how deep it is, and the other way round. */
export function isSideways(facing: Facing): boolean {
  return facing === Facing.Left || facing === Facing.Right;
}
