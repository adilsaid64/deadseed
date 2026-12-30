import type { RealItem } from "@deadseed/shared";

/** Some of one item: any number for ammo, and otherwise just 1. */
export interface Stack {
  readonly item: RealItem;
  readonly count: number;
}
