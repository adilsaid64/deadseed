import { ammoLeft, fitInBag, Item, type RealItem, tuning } from "@deadseed/shared";
import type { PlayerState } from "@deadseed/shared/messages";

const { mostAmmo, places } = tuning.bag;

/** Some of one item: a number of rounds for ammo, and otherwise just 1. */
export interface Stack {
  readonly item: RealItem;
  readonly count: number;
}

/** The part of a player that this looks after. */
type Carrier = Pick<PlayerState, "bag" | "slot" | "holding" | "ammoGained" | "ammoFired">;

/** What one player carries. This is the only place that puts anything in or takes anything out. */
export class Bag {
  readonly #carrier: Carrier;

  constructor(carrier: Carrier) {
    this.#carrier = carrier;
    for (let place = 0; place < places; place++) carrier.bag.push(Item.Nothing);
  }

  /**
   * Goes in their hands if those are empty, or else the first empty place. Returns whatever there
   * was no room for: what they were holding, or the rounds they couldn't carry.
   */
  add({ item, count }: Stack): Stack | undefined {
    const { bag, slot } = this.#carrier;
    if (item === Item.Ammo && bag.includes(Item.Ammo)) return this.#topUpAmmo(count);
    const swapped = fitInBag(this.#carrier, item) === "swaps" ? this.takeFromHands() : undefined;
    this.#put(bag[slot] === Item.Nothing ? slot : bag.indexOf(Item.Nothing), item);
    if (item === Item.Ammo) this.#carrier.ammoGained += count;
    return swapped;
  }

  takeFromHands(): Stack | undefined {
    return this.#takeFrom(this.#carrier.slot);
  }

  /** Takes everything out. */
  empty(): Stack[] {
    return [...this.#carrier.bag.keys()].flatMap((place) => this.#takeFrom(place) ?? []);
  }

  /** Call after firing. Ammo stops taking up a place once the last round has gone. */
  clearSpentAmmo(): void {
    if (ammoLeft(this.#carrier) > 0) return;
    const place = this.#carrier.bag.indexOf(Item.Ammo);
    if (place !== -1) this.#put(place, Item.Nothing);
  }

  #takeFrom(place: number): Stack | undefined {
    const item = this.#carrier.bag[place];
    if (!item) return undefined;
    const count = item === Item.Ammo ? ammoLeft(this.#carrier) : 1;
    if (item === Item.Ammo) this.#carrier.ammoGained -= count;
    this.#put(place, Item.Nothing);
    return { item, count };
  }

  #topUpAmmo(rounds: number): Stack | undefined {
    const taken = Math.min(rounds, mostAmmo - ammoLeft(this.#carrier));
    this.#carrier.ammoGained += taken;
    return taken < rounds ? { item: Item.Ammo, count: rounds - taken } : undefined;
  }

  #put(place: number, item: Item): void {
    this.#carrier.bag[place] = item;
    if (place === this.#carrier.slot) this.#carrier.holding = item;
  }
}
