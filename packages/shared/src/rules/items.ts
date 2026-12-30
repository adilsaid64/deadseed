import { Item, type RealItem } from "../kinds.ts";
import { items } from "../tuning.ts";

/** Worked out from the tuning, so an item can never be one thing there and another here. */
type UsedTo<Use> = {
  [Each in RealItem]: (typeof items)[Each]["use"] extends Use ? Each : never;
}[RealItem];

export type Gun = UsedTo<"shoot">;
export type Healer = UsedTo<"heal">;

export function isGun(item: Item): item is Gun {
  return item !== Item.Nothing && items[item].use === "shoot";
}

export function isHealer(item: Item): item is Healer {
  return item !== Item.Nothing && items[item].use === "heal";
}
