import { type BagItem, fitInBag, type Holdable, Item, tuning } from "@deadseed/shared";
import type { PlayerState } from "@deadseed/shared/messages";

/** The part of a player that this looks after. */
type Carrier = Pick<PlayerState, "bag" | "slot" | "holding">;

/** What one player carries. This is the only place that puts anything in or takes anything out. */
export class Bag {
  readonly #carrier: Carrier;

  constructor(carrier: Carrier) {
    this.#carrier = carrier;
    for (let place = 0; place < tuning.bag.places; place++) carrier.bag.push(Item.Nothing);
  }

  /**
   * Goes in their hands if those are empty, or else the first empty place. If there is no room, it
   * is swapped with what they were holding, which is returned.
   */
  add(item: BagItem): BagItem | undefined {
    const { bag, slot } = this.#carrier;
    const swapped = fitInBag(this.#carrier, item) === "swaps" ? this.takeFromHands() : undefined;
    this.#put(bag[slot] === Item.Nothing ? slot : bag.indexOf(Item.Nothing), item);
    return swapped;
  }

  takeFromHands(): BagItem | undefined {
    return this.#takeFrom(this.#carrier.slot);
  }

  /** Takes everything out. */
  empty(): BagItem[] {
    return [...this.#carrier.bag.keys()].flatMap((place) => this.#takeFrom(place) ?? []);
  }

  #takeFrom(place: number): BagItem | undefined {
    const item = this.#carrier.bag[place];
    if (!item) return undefined;
    this.#put(place, Item.Nothing);
    return item;
  }

  #put(place: number, item: Holdable): void {
    this.#carrier.bag[place] = item;
    if (place === this.#carrier.slot) this.#carrier.holding = item;
  }
}
