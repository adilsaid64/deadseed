import type { MatchState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { squadColour } from "../art/squads.ts";
import { find, write } from "../page.ts";
import { counted, squadName } from "./names.ts";
import { type Standing, standingsOf } from "./standings.ts";

/** Below this, the clock turns red. */
const NEARLY_OVER_SECONDS = 60;

/** The time left, and how each squad is doing. */
export class Scoreboard {
  readonly #clock = find("clock", HTMLElement);
  readonly #scores = find("scores", HTMLElement);
  #shown = "";

  show(state: MatchState, yourSquad: number): void {
    const { secondsLeft } = state;
    const seconds = String(secondsLeft % 60).padStart(2, "0");
    write(this.#clock, `${Math.floor(secondsLeft / 60)}:${seconds}`);
    this.#clock.classList.toggle("nearly-over", secondsLeft <= NEARLY_OVER_SECONDS);

    const standings = standingsOf(state);
    // This lasts from one match to the next, and you may have changed squad.
    const scores = standings.map(({ squad, points, bases }) => [squad, points, bases]);
    const now = [yourSquad, ...scores].join();
    if (now === this.#shown) return;
    this.#shown = now;
    this.#scores.replaceChildren(...standings.map((standing) => scoreOf(standing, yourSquad)));
  }
}

/** With a square for each base they hold. */
function scoreOf({ squad, points, bases }: Standing, yourSquad: number): HTMLElement {
  const line = document.createElement("li");
  line.style.setProperty("--squad", css(squadColour(squad, yourSquad)));
  const who = document.createElement("span");
  who.textContent = squad === yourSquad ? "You" : squadName(squad);
  const score = document.createElement("strong");
  score.textContent = String(points);
  const held = document.createElement("span");
  held.className = "held";
  held.role = "img";
  held.ariaLabel = counted(bases, "base");
  held.append(...Array.from({ length: bases }, () => document.createElement("i")));
  line.append(who, score, held);
  return line;
}
