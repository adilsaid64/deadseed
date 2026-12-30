import { type Ammo, Item } from "../kinds.ts";

/**
 * All that someone has ever fired of each. Kept apart from what they gained, so that the server and
 * the browser's prediction never change the same number. Prediction only copies plain numbers, which
 * is why these aren't in a list.
 */
export interface AmmoFired {
  lightFired: number;
  heavyFired: number;
  shellsFired: number;
}

/** All that they have ever picked up, less any they lost. Only the server changes these. */
export interface AmmoGained {
  lightGained: number;
  heavyGained: number;
  shellsGained: number;
}

interface Counts {
  readonly gained: keyof AmmoGained;
  readonly fired: keyof AmmoFired;
}

const counts: Readonly<Record<Ammo, Counts>> = {
  [Item.LightRounds]: { gained: "lightGained", fired: "lightFired" },
  [Item.HeavyRounds]: { gained: "heavyGained", fired: "heavyFired" },
  [Item.Shells]: { gained: "shellsGained", fired: "shellsFired" },
};

export function ammoLeft(ammo: Ammo, gained: Readonly<AmmoGained>, fired: AmmoFired): number {
  return gained[counts[ammo].gained] - fired[counts[ammo].fired];
}

export function countFired(ammo: Ammo, fired: AmmoFired): void {
  fired[counts[ammo].fired]++;
}

/** A negative amount is for when they lose some. */
export function countGained(ammo: Ammo, gained: AmmoGained, amount: number): void {
  gained[counts[ammo].gained] += amount;
}
