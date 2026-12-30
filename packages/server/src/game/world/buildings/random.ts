import type { Random } from "@deadseed/shared";
import type { Range } from "./plans.ts";

/** A whole number, which can be either end or anything between. */
export function between([least, most]: Range, random: Random): number {
  return least + Math.floor(random() * (most - least + 1));
}
