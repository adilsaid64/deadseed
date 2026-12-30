/**
 * Everything here is sent as a number. What each one can do is in the tuning, here and on the server.
 * Adding one here without filling those in is an error, so nothing gets forgotten.
 */

export const Gun = { Pistol: 0 } as const;
export type Gun = (typeof Gun)[keyof typeof Gun];

export const ZombieKind = { Walker: 0 } as const;
export type ZombieKind = (typeof ZombieKind)[keyof typeof ZombieKind];

/** What state someone is in, whether a person or a zombie. */
export const Condition = { Up: 0, Dead: 1 } as const;
export type Condition = (typeof Condition)[keyof typeof Condition];

/** The first four are landmarks. Every map has one of each. */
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
} as const;
export type FurnitureKind = (typeof FurnitureKind)[keyof typeof FurnitureKind];

/** Which way furniture faces, as quarter turns clockwise. */
export const Facing = { Down: 0, Left: 1, Up: 2, Right: 3 } as const;
export type Facing = (typeof Facing)[keyof typeof Facing];
