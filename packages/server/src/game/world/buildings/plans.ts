import { BuildingKind, FurnitureKind } from "@deadseed/shared";
import type { RoomKind } from "./rooms.ts";

/** The least and the most. */
export type Range = readonly [least: number, most: number];

/**
 * What a kind of building is made of. Two of the same kind never need to look alike: the size,
 * shape, rooms and furniture are all picked afresh, within these.
 */
export interface Plan {
  /** In tiles, including the walls. */
  readonly width: Range;
  readonly height: Range;
  /** The share that are missing a corner, if they are big enough. */
  readonly cornerless: number;
  readonly rooms: Range;
  /** Always here. The first gets the biggest room, and so on. */
  readonly mustHave: readonly RoomKind[];
  /** Any other rooms are picked from these. */
  readonly mayHave: readonly RoomKind[];
  readonly doorWidth: number;
  /** The share of its outer wall that has fallen down. */
  readonly ruined: number;
  readonly isPaved: boolean;
}

/** Every kind must be here, or it is a type error. */
export const plans: Readonly<Record<BuildingKind, Plan>> = {
  [BuildingKind.Hospital]: {
    width: [13, 16],
    height: [10, 13],
    cornerless: 0.5,
    rooms: [3, 5],
    mustHave: ["ward", "reception"],
    mayHave: ["ward", "surgery", "store", "office"],
    doorWidth: 2,
    ruined: 0.03,
    isPaved: true,
  },
  [BuildingKind.Armoury]: {
    width: [11, 14],
    height: [9, 12],
    cornerless: 0.3,
    rooms: [2, 4],
    mustHave: ["gun room", "ammo store"],
    mayHave: ["lockers", "office", "gun room", "bunks"],
    doorWidth: 2,
    ruined: 0,
    isPaved: false,
  },
  [BuildingKind.Garage]: {
    width: [12, 16],
    height: [9, 12],
    cornerless: 0.6,
    rooms: [2, 3],
    mustHave: ["car bay", "workshop"],
    mayHave: ["store", "office", "workshop"],
    doorWidth: 4,
    ruined: 0.03,
    isPaved: true,
  },
  [BuildingKind.RadioTower]: {
    width: [10, 13],
    height: [9, 12],
    cornerless: 0.3,
    rooms: [2, 4],
    mustHave: ["mast", "control room"],
    mayHave: ["bunks", "store", "office"],
    doorWidth: 2,
    ruined: 0.08,
    isPaved: false,
  },
  [BuildingKind.House]: {
    width: [7, 12],
    height: [6, 10],
    cornerless: 0.5,
    rooms: [2, 3],
    mustHave: ["living room", "bedroom"],
    mayHave: ["kitchen", "bedroom"],
    doorWidth: 2,
    ruined: 0.06,
    isPaved: false,
  },
  [BuildingKind.Shop]: {
    width: [8, 11],
    height: [7, 9],
    cornerless: 0,
    rooms: [1, 2],
    mustHave: ["shop floor"],
    mayHave: ["store", "office"],
    doorWidth: 3,
    ruined: 0.08,
    isPaved: false,
  },
  [BuildingKind.Warehouse]: {
    width: [10, 13],
    height: [8, 11],
    cornerless: 0.3,
    rooms: [1, 2],
    mustHave: ["stacks"],
    mayHave: ["office", "store"],
    doorWidth: 3,
    ruined: 0.05,
    isPaved: true,
  },
};

/**
 * Every map has one of each of these, one to a quarter, so squads can each have their own. Each is
 * no use without one particular thing inside.
 */
export const LANDMARKS = [
  { kind: BuildingKind.Hospital, needs: FurnitureKind.Bed },
  { kind: BuildingKind.Armoury, needs: FurnitureKind.GunRack },
  { kind: BuildingKind.Garage, needs: FurnitureKind.Car },
  { kind: BuildingKind.RadioTower, needs: FurnitureKind.Mast },
] as const;

/** The rest are picked from these. Being here more than once makes one more common. */
export const ORDINARY = [
  BuildingKind.House,
  BuildingKind.House,
  BuildingKind.House,
  BuildingKind.Shop,
  BuildingKind.Warehouse,
] as const;
