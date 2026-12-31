import { type GameMap, NOBODY } from "@deadseed/shared";
import type { BaseState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { squadColour } from "../art/squads.ts";
import { find, write } from "../page.ts";
import type { Danger } from "./Dangers.ts";
import { baseName, counted, sideName } from "./names.ts";

/** What is happening to the base that you are in, and how far someone has got with taking it. */
export class CaptureBar {
  readonly #box = find("capture", HTMLElement);
  readonly #words = find("capture-words", HTMLElement);
  readonly #track = find("capture-track", HTMLElement);
  readonly #map: GameMap;
  readonly #squad: number;

  constructor(map: GameMap, squad: number) {
    this.#map = map;
    this.#squad = squad;
  }

  draw(base: BaseState | undefined, dangers: readonly Danger[]): void {
    const danger = dangers.find(({ building }) => building === base?.building);
    const words = base && this.#wordsFor(base, danger?.secondsLeft ?? 0);
    this.#box.hidden = !words;
    if (!base || !words) return;
    write(this.#words, words);
    const { taken, taker } = base;
    this.#track.hidden = taker === NOBODY;
    this.#box.style.setProperty("--done", String(taken / 100));
    this.#box.style.setProperty("--squad", css(squadColour(taker, this.#squad)));
  }

  #wordsFor(base: BaseState, secondsToWave: number): string | undefined {
    const { building, holder, taker, isBeingTaken, zombies } = base;
    const name = baseName(this.#map, building);
    const isYours = holder === this.#squad;
    if (zombies > 0 && !isYours) return `${counted(zombies, "zombie")} left in the ${name}`;
    if (isBeingTaken) {
      return `${taker === this.#squad ? "You are" : `${sideName(taker)} is`} taking the ${name}`;
    }
    // They got somewhere with it, but are being fought or have gone.
    if (taker !== NOBODY) return isYours ? `Saving the ${name}` : `Enemies are in the ${name}`;
    if (secondsToWave > 0) return `Zombies are coming in ${counted(secondsToWave, "second")}`;
    return undefined;
  }
}
