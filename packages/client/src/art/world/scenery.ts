import type { BiomeId } from "@deadseed/shared";
import { CITY_LOOKS, COUNTRY_LOOKS, type Looks } from "./looks.ts";
import { streets } from "./streets.ts";
import type { Terrain } from "./terrain.ts";
import type { TreeKind } from "./trees.ts";
import { wilds } from "./wilds.ts";

/** What sets one kind of map apart from another, besides its colours. */
interface Scenery {
  readonly terrain: Terrain;
  /** What its buildings are made of. */
  readonly looks: Looks;
  /** Which kinds stand on its tree tiles. A kind listed twice is twice as common. */
  readonly trees: readonly TreeKind[];
  /** Whether they grew there. If not, someone put them down in straight lines. */
  readonly hasWoods: boolean;
  /** Whether its buildings have neon lights and signs, instead of painted signs. */
  readonly hasNeon: boolean;
}

const countryside = {
  terrain: wilds,
  looks: COUNTRY_LOOKS,
  hasWoods: true,
  hasNeon: false,
} as const;

/** Every kind of map must be here, or it is a type error. */
export const SCENERY: Readonly<Record<BiomeId, Scenery>> = {
  town: { ...countryside, trees: ["pine", "broadleaf", "broadleaf", "thicket", "bare"] },
  frozen: { ...countryside, trees: ["bare", "pine", "pine", "pine", "thicket"] },
  dust: { ...countryside, trees: ["thicket", "bare", "bare", "thicket", "broadleaf"] },
  marsh: { ...countryside, trees: ["thicket", "broadleaf", "bare", "thicket", "broadleaf"] },
  city: {
    terrain: streets,
    looks: CITY_LOOKS,
    trees: ["container", "vending", "container", "kiosk", "cooler"],
    hasWoods: false,
    hasNeon: true,
  },
};
