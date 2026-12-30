import { AMMO, type Ammo, ammoLeft, countGained, tuning } from "@deadseed/shared";
import type { PlayerState } from "@deadseed/shared/messages";
import type { Stack } from "./Stack.ts";

/** Where one player keeps ammo, apart from their bag. Firing is what takes it out again. */
export class Pouch {
  readonly #carrier: PlayerState;

  constructor(carrier: PlayerState) {
    this.#carrier = carrier;
  }

  /** Returns how much of it there was room for. */
  add(ammo: Ammo, count: number): number {
    const taken = Math.min(count, tuning.pouch[ammo] - this.#left(ammo));
    countGained(ammo, this.#carrier, taken);
    return taken;
  }

  /** Takes everything out. */
  empty(): Stack[] {
    return AMMO.flatMap((ammo) => {
      const count = this.#left(ammo);
      countGained(ammo, this.#carrier, -count);
      return count > 0 ? { item: ammo, count } : [];
    });
  }

  #left(ammo: Ammo): number {
    return ammoLeft(ammo, this.#carrier, this.#carrier);
  }
}
