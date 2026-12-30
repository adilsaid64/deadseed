import type { BiomeId } from "@deadseed/shared";

export const BIOMES = [
  { id: "town", name: "Overgrown town", waterLevel: 0.35, woodLevel: 0.55 },
  { id: "frozen", name: "Frozen outpost", waterLevel: 0.37, woodLevel: 0.56 },
  { id: "dust", name: "Dust bowl", waterLevel: 0.27, woodLevel: 0.6 },
  { id: "marsh", name: "Drowned marsh", waterLevel: 0.43, woodLevel: 0.57 },
] as const satisfies readonly { id: BiomeId; [setting: string]: unknown }[];

export type Biome = (typeof BIOMES)[number];
