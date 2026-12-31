import type { Building, Furniture, Random, TileGrid } from "@deadseed/shared";

/** What a layout puts on the map, as well as the ground itself. Buildings are only plots until later. */
interface Settlement {
  /** One of each landmark, each in its own quarter of the map, and any others. */
  readonly buildings: readonly Building[];
  /** Standing outside. Its tiles are already filled in. */
  readonly furniture: readonly Furniture[];
}

/** Fills in the ground of a blank map, and decides where its buildings go. */
export type LayOut = (grid: TileGrid, seed: number, random: Random) => Settlement;

/** How many tiles thick the edge of every map is. It covers whatever the layout put there. */
export const BORDER = 2;
