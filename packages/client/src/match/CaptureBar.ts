import { type GameMap, isInBuilding, NOBODY, type Point } from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { squadColour } from "../art/squads.ts";
import { find, write } from "../page.ts";
import { baseName, squadName } from "./names.ts";

/** How far someone has got with taking the base that you are in. */
export class CaptureBar {
  readonly #box = find("capture", HTMLElement);
  readonly #words = find("capture-words", HTMLElement);
  readonly #map: GameMap;
  readonly #bases: MatchState["bases"];
  readonly #squad: number;

  constructor(map: GameMap, bases: MatchState["bases"], squad: number) {
    this.#map = map;
    this.#bases = bases;
    this.#squad = squad;
  }

  draw(you: Point): void {
    const base = this.#bases.find(({ building, taker }) => {
      const area = this.#map.buildings[building];
      return area !== undefined && taker !== NOBODY && isInBuilding(this.#map, area, you);
    });
    this.#box.hidden = !base;
    if (!base) return;
    const { building, taken, taker } = base;
    const who = taker === this.#squad ? "You are" : `${squadName(taker)} is`;
    write(this.#words, `${who} taking the ${baseName(this.#map, building)}`);
    this.#box.style.setProperty("--done", String(taken / 100));
    this.#box.style.setProperty("--squad", css(squadColour(taker, this.#squad)));
  }
}
