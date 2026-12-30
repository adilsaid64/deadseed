import { find } from "../page.ts";

/** Offers to repair a door while you are close to one that needs it. */
export class RepairButton {
  readonly #button = find("repair", HTMLButtonElement);
  readonly #words = find("repair-words", HTMLElement);

  /** Takes how healthy the door is, if there is one. */
  show(health: number | undefined): void {
    this.#button.hidden = health === undefined;
    if (health === undefined) return;
    const words = `Hold to repair the door (${health}%)`;
    // Changing the page is slow, and this runs every frame.
    if (this.#words.textContent !== words) this.#words.textContent = words;
  }
}
