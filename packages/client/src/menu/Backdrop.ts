import type { Game } from "phaser";
import { find } from "../page.ts";
import { openScene } from "../scene/openScene.ts";
import { ClearingScene } from "./ClearingScene.ts";

/** The live scene behind the menu. It is only decoration, so the menu works without it. */
export class Backdrop {
  readonly #stage = find("stage", HTMLElement);
  #game: Game | undefined;

  /** The clearing depends on the seed, so it is a new one each time. */
  show(seed: number): void {
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      this.#game = openScene(ClearingScene, { seed, stage: this.#stage, isStill });
    } catch (error) {
      console.warn("Couldn't draw what goes behind the menu", error);
    }
  }

  hide(): void {
    this.#game?.destroy(true);
    this.#game = undefined;
  }
}
