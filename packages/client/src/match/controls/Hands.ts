import { type PlayerInput, tuning } from "@deadseed/shared";

const { places } = tuning.bag;

/** What the player wants to do with their bag. Every device shares this, so switching keeps it. */
export class Hands {
  #slot = 0;
  #wantsToPickUp = false;
  #wantsToDrop = false;

  choose(slot: number): void {
    if (slot >= 0 && slot < places) this.#slot = slot;
  }

  /** Goes round to the other end after the last. */
  chooseNext(step: 1 | -1): void {
    this.#slot = (this.#slot + step + places) % places;
  }

  pickUp(): void {
    this.#wantsToPickUp = true;
  }

  drop(): void {
    this.#wantsToDrop = true;
  }

  /** What to do this tick. Each press counts once. */
  read(): Pick<PlayerInput, "slot" | "pickUp" | "drop"> {
    const [pickUp, drop] = [this.#wantsToPickUp, this.#wantsToDrop];
    this.letGo();
    return { slot: this.#slot, pickUp, drop };
  }

  letGo(): void {
    this.#wantsToPickUp = false;
    this.#wantsToDrop = false;
  }
}
