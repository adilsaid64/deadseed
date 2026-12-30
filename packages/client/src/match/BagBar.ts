import { ammoLeft, type Carried, Item, isGun, type PlayerBody, tuning } from "@deadseed/shared";
import { itemArt } from "../art/items/itemArt.ts";
import { find } from "../page.ts";

/** On each box, with its place in the bag. */
export const BAG_SLOT = "data-slot";

const { places } = tuning.bag;
/** Icons are drawn bigger than shown, so they are sharp on a phone. */
const ICON = { width: 88, scale: 2.2 };

interface Box {
  readonly button: HTMLButtonElement;
  readonly pen: CanvasRenderingContext2D;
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

  show(carrier: Carried & Pick<PlayerBody, "slot" | "ammoFired">): void {
    const rounds = ammoLeft(carrier);
    const bag = Array.from({ length: places }, (_, place) => carrier.bag[place] ?? Item.Nothing);
    const shown = JSON.stringify([bag, carrier.slot, rounds]);
    if (shown === this.#shown) return;
    this.#shown = shown;
    bag.forEach((item, place) => {
      this.#showBox(place, item, place === carrier.slot, rounds);
    });
  }

  #showBox(place: number, item: Item, isChosen: boolean, rounds: number): void {
    const box = this.#boxes[place];
    if (!box) return;
    const { button, count, pen } = box;
    button.ariaPressed = String(isChosen);
    button.ariaLabel = `${place + 1}: ${item === Item.Nothing ? "Empty" : itemArt[item].name}`;
    const needsAmmo = isGun(item) && tuning.items[item].needsAmmo;
    count.textContent = item === Item.Ammo || needsAmmo ? String(rounds) : "";
    button.classList.toggle("out-of-ammo", needsAmmo && rounds === 0);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, ICON.width, ICON.width);
    if (item === Item.Nothing) return;
    pen.setTransform(ICON.scale, 0, 0, ICON.scale, ICON.width / 2, ICON.width / 2);
    itemArt[item].draw(pen);
  }
}

function makeBox(place: number): Box {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute(BAG_SLOT, String(place));
  const icon = document.createElement("canvas");
  icon.width = icon.height = ICON.width;
  const pen = icon.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const key = document.createElement("kbd");
  key.textContent = String(place + 1);
  const count = document.createElement("span");
  button.append(icon, key, count);
  return { button, pen, count };
}
