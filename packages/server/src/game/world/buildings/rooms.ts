import { FurnitureKind } from "@deadseed/shared";

const { Bed, Sofa, Table, Wardrobe, Shelf, Counter, Crate, Desk } = FurnitureKind;
const { GunRack, Locker, Car, Workbench, Tyres, Mast, Planter, Barrier } = FurnitureKind;

export type Side = "top" | "right" | "bottom" | "left";

/** One thing to do when filling a room. Anything that doesn't fit is left out. */
export type Step =
  /** Along the walls with its back to them, leaving this many empty tiles between. */
  | {
      readonly put: "against";
      readonly kind: FurnitureKind;
      readonly sides: readonly Side[];
      readonly gap: number;
      /** On each side. */
      readonly most?: number;
    }
  /** Rows across the whole room, with space to walk between. */
  | { readonly put: "in rows"; readonly kind: FurnitureKind }
  | { readonly put: "in the middle"; readonly kind: FurnitureKind }
  | { readonly put: "anywhere"; readonly kind: FurnitureKind; readonly count: number };

export type RoomKind = keyof typeof rooms;

/** Each room picks one of its arrangements, and may flip it over. The first step is what it is for. */
export const rooms = {
  ward: [
    [
      { put: "against", kind: Bed, sides: ["top", "bottom"], gap: 1 },
      { put: "against", kind: Locker, sides: ["left"], gap: 1, most: 2 },
    ],
    [
      { put: "against", kind: Bed, sides: ["left", "right"], gap: 1 },
      { put: "in the middle", kind: Desk },
    ],
    [
      { put: "against", kind: Bed, sides: ["top"], gap: 1 },
      { put: "against", kind: Locker, sides: ["bottom"], gap: 0, most: 3 },
      { put: "anywhere", kind: Table, count: 1 },
    ],
  ],
  reception: [
    [
      { put: "in the middle", kind: Counter },
      { put: "against", kind: Sofa, sides: ["top", "bottom"], gap: 1 },
    ],
    [
      { put: "against", kind: Counter, sides: ["left"], gap: 0, most: 1 },
      { put: "against", kind: Sofa, sides: ["right", "top"], gap: 1 },
    ],
  ],
  surgery: [
    [
      { put: "in the middle", kind: Bed },
      { put: "against", kind: Locker, sides: ["top", "left"], gap: 1 },
    ],
    [
      { put: "in the middle", kind: Bed },
      { put: "against", kind: Counter, sides: ["top"], gap: 0, most: 1 },
    ],
  ],
  store: [
    [
      { put: "in rows", kind: Shelf },
      { put: "anywhere", kind: Crate, count: 2 },
    ],
    [
      { put: "against", kind: Shelf, sides: ["top", "left"], gap: 0 },
      { put: "anywhere", kind: Crate, count: 3 },
    ],
    [{ put: "anywhere", kind: Crate, count: 6 }],
  ],
  office: [
    [
      { put: "in the middle", kind: Desk },
      { put: "against", kind: Locker, sides: ["top"], gap: 0, most: 2 },
    ],
    [
      { put: "against", kind: Desk, sides: ["top", "left"], gap: 1 },
      { put: "against", kind: Sofa, sides: ["bottom"], gap: 0, most: 1 },
    ],
  ],
  "gun room": [
    [
      { put: "against", kind: GunRack, sides: ["top", "left", "right"], gap: 1 },
      { put: "in the middle", kind: Table },
    ],
    [
      { put: "in rows", kind: GunRack },
      { put: "against", kind: Locker, sides: ["left"], gap: 0, most: 3 },
    ],
    [
      { put: "against", kind: GunRack, sides: ["top", "bottom"], gap: 0 },
      { put: "in the middle", kind: Workbench },
    ],
  ],
  "ammo store": [
    [
      { put: "against", kind: Crate, sides: ["top", "left"], gap: 0 },
      { put: "anywhere", kind: Crate, count: 1 },
    ],
    [
      { put: "in rows", kind: Shelf },
      { put: "anywhere", kind: Crate, count: 3 },
    ],
  ],
  lockers: [
    [
      { put: "against", kind: Locker, sides: ["top", "bottom"], gap: 0 },
      { put: "in the middle", kind: Table },
    ],
    [{ put: "against", kind: Locker, sides: ["left", "right"], gap: 0 }],
  ],
  "car bay": [
    [
      { put: "against", kind: Car, sides: ["top"], gap: 1 },
      { put: "anywhere", kind: Tyres, count: 3 },
    ],
    [
      { put: "against", kind: Car, sides: ["left"], gap: 1 },
      { put: "against", kind: Workbench, sides: ["right"], gap: 1 },
    ],
    [
      { put: "in the middle", kind: Car },
      { put: "against", kind: Workbench, sides: ["top"], gap: 1 },
      { put: "anywhere", kind: Tyres, count: 2 },
    ],
  ],
  workshop: [
    [
      { put: "against", kind: Workbench, sides: ["top", "left"], gap: 1 },
      { put: "anywhere", kind: Tyres, count: 2 },
    ],
    [
      { put: "in the middle", kind: Workbench },
      { put: "against", kind: Shelf, sides: ["top"], gap: 0 },
      { put: "anywhere", kind: Tyres, count: 1 },
    ],
  ],
  mast: [
    [
      { put: "in the middle", kind: Mast },
      { put: "anywhere", kind: Crate, count: 2 },
    ],
    [
      { put: "in the middle", kind: Mast },
      { put: "against", kind: Desk, sides: ["left"], gap: 1, most: 2 },
    ],
  ],
  "control room": [
    [
      { put: "against", kind: Desk, sides: ["top", "left"], gap: 0 },
      { put: "against", kind: Locker, sides: ["bottom"], gap: 1, most: 2 },
    ],
    [{ put: "in rows", kind: Desk }],
    [
      { put: "against", kind: Desk, sides: ["top", "bottom"], gap: 0 },
      { put: "in the middle", kind: Table },
    ],
  ],
  bunks: [
    [
      { put: "against", kind: Bed, sides: ["top"], gap: 1 },
      { put: "against", kind: Locker, sides: ["bottom"], gap: 1 },
    ],
    [{ put: "against", kind: Bed, sides: ["left", "right"], gap: 1 }],
  ],
  "living room": [
    [
      { put: "against", kind: Sofa, sides: ["top"], gap: 0, most: 1 },
      { put: "in the middle", kind: Table },
      { put: "against", kind: Wardrobe, sides: ["left"], gap: 0, most: 1 },
    ],
    [
      { put: "against", kind: Sofa, sides: ["left", "top"], gap: 0, most: 1 },
      { put: "anywhere", kind: Table, count: 1 },
    ],
    [
      { put: "against", kind: Shelf, sides: ["top"], gap: 1 },
      { put: "in the middle", kind: Sofa },
    ],
  ],
  bedroom: [
    [
      { put: "against", kind: Bed, sides: ["top"], gap: 1, most: 1 },
      { put: "against", kind: Wardrobe, sides: ["left", "right"], gap: 0, most: 1 },
    ],
    [
      { put: "against", kind: Bed, sides: ["left"], gap: 1, most: 2 },
      { put: "against", kind: Desk, sides: ["bottom"], gap: 0, most: 1 },
    ],
  ],
  kitchen: [
    [
      { put: "against", kind: Counter, sides: ["top", "left"], gap: 0, most: 1 },
      { put: "in the middle", kind: Table },
    ],
    [
      { put: "against", kind: Counter, sides: ["top"], gap: 0 },
      { put: "anywhere", kind: Table, count: 1 },
    ],
  ],
  "shop floor": [
    [
      { put: "in rows", kind: Shelf },
      { put: "against", kind: Counter, sides: ["left"], gap: 0, most: 1 },
    ],
    [
      { put: "against", kind: Shelf, sides: ["top", "left", "right"], gap: 0 },
      { put: "in the middle", kind: Counter },
    ],
  ],
  stacks: [
    [{ put: "anywhere", kind: Crate, count: 14 }],
    [
      { put: "in rows", kind: Shelf },
      { put: "anywhere", kind: Crate, count: 4 },
    ],
    [
      { put: "against", kind: Crate, sides: ["top", "bottom"], gap: 0 },
      { put: "anywhere", kind: Crate, count: 5 },
    ],
  ],
} as const satisfies Readonly<Record<string, readonly (readonly [Step, ...Step[]])[]>>;

/** How many tiles each takes up, when it faces down. */
export const furnitureSizes: Readonly<
  Record<FurnitureKind, { readonly wide: number; readonly deep: number }>
> = {
  [Bed]: { wide: 1, deep: 2 },
  [Sofa]: { wide: 2, deep: 1 },
  [Table]: { wide: 2, deep: 1 },
  [Wardrobe]: { wide: 1, deep: 1 },
  [Shelf]: { wide: 2, deep: 1 },
  [Counter]: { wide: 3, deep: 1 },
  [Crate]: { wide: 1, deep: 1 },
  [Desk]: { wide: 2, deep: 1 },
  [GunRack]: { wide: 2, deep: 1 },
  [Locker]: { wide: 1, deep: 1 },
  [Car]: { wide: 2, deep: 3 },
  [Workbench]: { wide: 2, deep: 1 },
  [Tyres]: { wide: 1, deep: 1 },
  [Mast]: { wide: 2, deep: 2 },
  [Planter]: { wide: 2, deep: 1 },
  [Barrier]: { wide: 2, deep: 1 },
};
