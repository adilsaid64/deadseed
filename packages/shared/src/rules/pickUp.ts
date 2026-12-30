import type { Point } from "../geometry.ts";
import { type BagItem, Item, isAmmo, type RealItem } from "../kinds.ts";
import { bag, player } from "../tuning.ts";
import type { TileGrid } from "../world/tiles.ts";
import type { Carried, PlayerBody } from "./player.ts";
import { canSee, type Viewer } from "./vision.ts";

type Carrier = Pick<Carried & PlayerBody, "bag" | "holding">;
type Person = Viewer & Carrier & Pick<PlayerBody, "condition">;

/** Taking something puts it in, swaps it with what is in their hands, or would change nothing. */
type Fit = "fits" | "swaps" | "pointless";

export function fitInBag(carrier: Carrier, item: BagItem): Fit {
  if (Array.from(carrier.bag).includes(Item.Nothing)) return "fits";
  return carrier.holding === item ? "pointless" : "swaps";
}

interface Lying extends Point {
  readonly item: RealItem;
}

interface PickUp<T> {
  readonly id: string;
  readonly thing: T;
  readonly item: BagItem;
  readonly fit: Exclude<Fit, "pointless">;
}

/**
 * What they would get by picking up now: the nearest thing in reach that is worth taking. The
 * server uses this to decide, and browsers to show it. Things behind a wall are out of reach. Ammo is
 * never next, because they collect that just by walking over it.
 */
export function nextPickUp<T extends Lying>(
  map: TileGrid,
  person: Person,
  lying: Iterable<readonly [id: string, thing: T]>,
): PickUp<T> | undefined {
  if (!player.conditions[person.condition].canAct) return undefined;
  let next: PickUp<T> | undefined;
  let closest: number = bag.reach;
  for (const [id, thing] of lying) {
    const { item } = thing;
    if (isAmmo(item)) continue;
    const distance = Math.hypot(thing.x - person.x, thing.y - person.y);
    if (distance >= closest || !canSee(person, thing, map)) continue;
    const fit = fitInBag(person, item);
    if (fit === "pointless") continue;
    closest = distance;
    next = { id, thing, item, fit };
  }
  return next;
}
