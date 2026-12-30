import type { Random } from "@deadseed/shared";

export type Range = readonly [least: number, most: number];

/** A whole number, which can be either end or anything between. */
export function between([least, most]: Range, random: Random): number {
  return least + Math.floor(random() * (most - least + 1));
}
