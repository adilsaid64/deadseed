import { type Ammo, type BagItem, type Holdable, Item } from "../kinds.ts";
import { items } from "../tuning.ts";

/** Worked out from the tuning, so an item can never be one thing there and another here. */
type UsedTo<Use> = {
  [Each in BagItem]: (typeof items)[Each]["use"] extends Use ? Each : never;
}[BagItem];

export type Gun = UsedTo<"shoot">;
export type Healer = UsedTo<"heal">;

export function isGun(item: Holdable): item is Gun {
  return item !== Item.Nothing && items[item].use === "shoot";
}

export function isHealer(item: Holdable): item is Healer {
  return item !== Item.Nothing && items[item].use === "heal";
}

/** Nothing for a gun that never runs out, or for anything that isn't a gun. */
export function ammoFor(item: Holdable): Ammo | undefined {
  return isGun(item) ? items[item].ammo : undefined;
}
