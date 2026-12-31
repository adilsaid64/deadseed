import { BuildingKind } from "@deadseed/shared";
import type { palette } from "../../palette.ts";

export type WallKind = keyof typeof palette.walls;
export type FloorKind = keyof typeof palette.floors;

interface BuildingLook {
  readonly walls: readonly WallKind[];
  readonly floors: readonly FloorKind[];
  readonly hasRugs?: boolean;
}

export type Looks = Readonly<Record<BuildingKind, BuildingLook>>;

/** What each kind can be made of. Landmarks have walls nothing else uses, so you know them. */
export const COUNTRY_LOOKS: Looks = {
  [BuildingKind.Hospital]: { walls: ["clinic"], floors: ["lino"] },
  [BuildingKind.Armoury]: { walls: ["steel"], floors: ["concrete"] },
  [BuildingKind.Garage]: { walls: ["painted"], floors: ["concrete"] },
  [BuildingKind.RadioTower]: { walls: ["panel"], floors: ["concrete", "tiles"] },
  [BuildingKind.House]: {
    walls: ["brick", "timber", "plaster"],
    floors: ["planks", "tiles"],
    hasRugs: true,
  },
  [BuildingKind.Shop]: { walls: ["plaster", "brick"], floors: ["tiles"] },
  [BuildingKind.Warehouse]: { walls: ["stone"], floors: ["concrete"] },
};

/** All dark, because here you know a landmark by the colour of its lights. */
export const CITY_LOOKS: Looks = {
  [BuildingKind.Hospital]: { walls: ["glass"], floors: ["lino"] },
  [BuildingKind.Armoury]: { walls: ["alloy"], floors: ["concrete"] },
  [BuildingKind.Garage]: { walls: ["alloy"], floors: ["concrete"] },
  [BuildingKind.RadioTower]: { walls: ["carbon"], floors: ["concrete", "tiles"] },
  [BuildingKind.House]: { walls: ["carbon", "glass"], floors: ["tiles", "planks"], hasRugs: true },
  [BuildingKind.Shop]: { walls: ["glass", "carbon"], floors: ["tiles"] },
  [BuildingKind.Warehouse]: { walls: ["alloy"], floors: ["concrete"] },
};
