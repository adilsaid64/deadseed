import { type GameMap, isInBuilding, NOBODY, type Point } from "@deadseed/shared";
import type { BaseState, MatchState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { squadColour } from "../art/squads.ts";
import { find, write } from "../page.ts";
import { baseName, counted, squadName } from "./names.ts";

/** What stands between you and the base that you are in, or how far someone has got with it. */
export class CaptureBar {
  readonly #box = find("capture", HTMLElement);
  readonly #words = find("capture-words", HTMLElement);
  readonly #track = find("capture-track", HTMLElement);
  readonly #map: GameMap;
  readonly #bases: MatchState["bases"];
  readonly #squad: number;

  constructor(map: GameMap, bases: MatchState["bases"], squad: number) {
    this.#map = map;
    this.#bases = bases;
    this.#squad = squad;
  }

  draw(you: Point): void {
    const base = this.#bases.find(({ building }) => {
      const area = this.#map.buildings[building];
      return area !== undefined && isInBuilding(this.#map, area, you);
    });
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
    if (taker === NOBODY) return undefined;
    const who = taker === this.#squad ? "You are" : `${squadName(taker)} is`;
    return `${who} taking the ${name}`;
  }
}
