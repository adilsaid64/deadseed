import { type GameMap, NOBODY } from "@deadseed/shared";
import type { BaseState, WaveState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { squadColour } from "../art/squads.ts";
import { find, write } from "../page.ts";
import { baseName, counted, sideName } from "./names.ts";

/** What is happening to the base that you are in, and how far someone has got with taking it. */
export class CaptureBar {
  readonly #box = find("capture", HTMLElement);
  readonly #words = find("capture-words", HTMLElement);
  readonly #track = find("capture-track", HTMLElement);
  readonly #map: GameMap;
  readonly #wave: WaveState;
  readonly #squad: number;

  constructor(map: GameMap, wave: WaveState, squad: number) {
    this.#map = map;
    this.#wave = wave;
    this.#squad = squad;
  }

  draw(base: BaseState | undefined): void {
    const words = base && this.#wordsFor(base);
    this.#box.hidden = !words;
    if (!base || !words) return;
    write(this.#words, words);
    const { taken, taker } = base;
    this.#track.hidden = taker === NOBODY;
    this.#box.style.setProperty("--done", String(taken / 100));
    this.#box.style.setProperty("--squad", css(squadColour(taker, this.#squad)));
  }

  #wordsFor({ building, holder, taker, zombies }: BaseState): string | undefined {
    const name = baseName(this.#map, building);
    if (zombies > 0 && holder !== this.#squad)
      return `${counted(zombies, "zombie")} left in the ${name}`;
    if (taker === NOBODY) {
      const { building: target, secondsLeft } = this.#wave;
      const isNext = target === building && holder === this.#squad && secondsLeft > 0;
      return isNext ? `Zombies are coming in ${counted(secondsLeft, "second")}` : undefined;
    }
    const who = taker === this.#squad ? "You are" : `${sideName(taker)} is`;
    return `${who} taking the ${name}`;
  }
}
