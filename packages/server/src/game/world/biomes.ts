import { BIOME_IDS, type BiomeId, hashText } from "@deadseed/shared";
import { city } from "./layouts/city.ts";
import { countryside } from "./layouts/countryside.ts";
import type { LayOut } from "./layouts/layOut.ts";

export interface Biome {
  readonly id: BiomeId;
  readonly layOut: LayOut;
}

/** Every kind of map must be here, or it is a type error. */
const LAYOUTS: Readonly<Record<BiomeId, LayOut>> = {
  town: countryside({ waterLevel: 0.35, woodLevel: 0.55 }),
  frozen: countryside({ waterLevel: 0.37, woodLevel: 0.56 }),
  dust: countryside({ waterLevel: 0.27, woodLevel: 0.6 }),
  marsh: countryside({ waterLevel: 0.43, woodLevel: 0.57 }),
  city,
};

/** The kind of map a code grows. Each is as likely as any other. */
export function biomeOf(code: string): Biome {
  const id = BIOME_IDS[hashText(`b${code}`) % BIOME_IDS.length] ?? BIOME_IDS[0];
  return { id, layOut: LAYOUTS[id] };
}
