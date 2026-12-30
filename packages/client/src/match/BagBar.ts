import {
  type AmmoFired,
  ammoFor,
  ammoLeft,
  type Carried,
  type Holdable,
  Item,
  type PlayerBody,
  tuning,
} from "@deadseed/shared";
import { itemArt } from "../art/items/itemArt.ts";
import { find } from "../page.ts";
import { ItemIcon } from "./ItemIcon.ts";

/** On each box, with its place in the bag. */
export const BAG_SLOT = "data-slot";

const { places } = tuning.bag;

interface Box {
  readonly button: HTMLButtonElement;
  readonly icon: ItemIcon;
  readonly count: HTMLElement;
}

/** The boxes at the bottom of the screen, one for each place in your bag. */
export class BagBar {
  readonly #boxes: readonly Box[];
  /** What is on the page now. It is only changed when something is different. */
  #shown = "";

  constructor() {
    this.#boxes = Array.from({ length: places }, (_, place) => makeBox(place));
    find("bag", HTMLElement).replaceChildren(...this.#boxes.map(({ button }) => button));
  }

  show(carried: Carried, body: AmmoFired & Pick<PlayerBody, "slot">): void {
    const bag = Array.from({ length: places }, (_, place) => {
      const item = carried.bag[place] ?? Item.Nothing;
      const ammo = ammoFor(item);
      return { item, rounds: ammo && ammoLeft(ammo, carried, body) };
    });
    const shown = JSON.stringify([bag, body.slot]);
    if (shown === this.#shown) return;
    this.#shown = shown;
    bag.forEach(({ item, rounds }, place) => {
      this.#showBox(place, item, place === body.slot, rounds);
    });
  }

  /** The rounds are for guns that need them. */
  #showBox(place: number, item: Holdable, isChosen: boolean, rounds: number | undefined): void {
    const box = this.#boxes[place];
    if (!box) return;
    const { button, count, icon } = box;
    button.ariaPressed = String(isChosen);
    button.ariaLabel = `${place + 1}: ${item === Item.Nothing ? "Empty" : itemArt[item].name}`;
    count.textContent = rounds === undefined ? "" : String(rounds);
    button.classList.toggle("out-of-ammo", rounds === 0);
    icon.show(item);
  }
}

function makeBox(place: number): Box {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute(BAG_SLOT, String(place));
  const icon = new ItemIcon(2.2);
  const key = document.createElement("kbd");
  key.textContent = String(place + 1);
  const count = document.createElement("span");
  button.append(icon.canvas, key, count);
  return { button, icon, count };
}
