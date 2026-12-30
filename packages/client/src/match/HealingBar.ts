import { type Holdable, isHealer, tuning } from "@deadseed/shared";
import { find } from "../page.ts";

/** How far along you are with healing yourself. */
export class HealingBar {
  readonly #bar = find("healing", HTMLElement);

  show(ticks: number, holding: Holdable): void {
    const share = isHealer(holding) ? ticks / tuning.items[holding].ticksToUse : 0;
    this.#bar.hidden = share === 0;
    this.#bar.style.setProperty("--done", String(share));
  }
}
