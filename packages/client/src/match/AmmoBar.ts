import {
  AMMO,
  type Ammo,
  type AmmoFired,
  ammoFor,
  ammoLeft,
  type Carried,
  type PlayerBody,
} from "@deadseed/shared";
import { itemArt } from "../art/items/itemArt.ts";
import { find } from "../page.ts";
import { ItemIcon } from "./ItemIcon.ts";

interface Counter {
  readonly ammo: Ammo;
  readonly box: HTMLElement;
  readonly count: HTMLElement;
  /** What is on the page now. It is only changed when something is different. */
  shown: number | undefined;
}

/** How much ammo you have of each kind. It jumps when you walk over some. */
export class AmmoBar {
  readonly #counters: readonly Counter[] = AMMO.map(makeCounter);

  constructor() {
    find("ammo", HTMLElement).replaceChildren(...this.#counters.map(({ box }) => box));
  }

  show(carried: Carried, body: AmmoFired & Pick<PlayerBody, "holding">): void {
    const inUse = ammoFor(body.holding);
    for (const counter of this.#counters) {
      const { ammo, box, count, shown } = counter;
      box.classList.toggle("in-use", ammo === inUse);
      const left = ammoLeft(ammo, carried, body);
      if (left === shown) continue;
      counter.shown = left;
      count.textContent = String(left);
      box.classList.toggle("none", left === 0);
      if (shown !== undefined && left > shown) jump(box);
    }
  }
}

function jump(box: HTMLElement): void {
  box.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 300, easing: "ease-out" });
}

function makeCounter(ammo: Ammo): Counter {
  const box = document.createElement("li");
  box.title = itemArt[ammo].name;
  const icon = new ItemIcon(3.6);
  icon.canvas.role = "img";
  icon.canvas.ariaLabel = itemArt[ammo].name;
  icon.show(ammo);
  const count = document.createElement("span");
  box.append(icon.canvas, count);
  return { ammo, box, count, shown: undefined };
}
