import { type Holdable, Item, type nextPickUp } from "@deadseed/shared";
import { itemArt } from "../art/items/itemArt.ts";
import { find, write } from "../page.ts";

/** Says what picking up would get you, while there is something to get. */
export class PickUpButton {
  readonly #button = find("pick-up", HTMLButtonElement);
  readonly #words = find("pick-up-words", HTMLElement);

  show(next: ReturnType<typeof nextPickUp>, holding: Holdable): void {
    this.#button.hidden = !next;
    if (!next) return;
    const name = itemArt[next.item].name.toLowerCase();
    const words =
      next.fit === "swaps" && holding !== Item.Nothing
        ? `Swap ${itemArt[holding].name.toLowerCase()} for ${name}`
        : `Take ${name}`;
    write(this.#words, words);
  }
}
