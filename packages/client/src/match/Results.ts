import { buildingsOf, byRank, NOBODY } from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { squadColour } from "../art/squads.ts";
import type { MatchConnection } from "../online/connect.ts";
import { findSelf } from "../online/self.ts";
import { find } from "../page.ts";
import { counted, squadName } from "./names.ts";
import { type Standing, standingsOf } from "./standings.ts";

/** Who won, once a match is over. */
export class Results {
  readonly #page = find("results", HTMLElement);
  readonly #title = find("results-title", HTMLElement);
  readonly #reason = find("results-reason", HTMLElement);
  readonly #list = find("results-squads", HTMLElement);
  readonly #leave = find("results-leave", HTMLButtonElement);
  #room: MatchConnection | undefined;

  constructor() {
    this.#leave.addEventListener("click", () => void this.#room?.leave());
  }

  /** As things are now, so nobody disappears from it as they leave. */
  show(room: MatchConnection): void {
    this.#room = room;
    const { state } = room;
    const yourSquad = findSelf(room)?.member.squad ?? NOBODY;
    this.#title.textContent = titleFor(state.winner, yourSquad);
    this.#reason.textContent = reasonFor(state, yourSquad);
    this.#list.replaceChildren(
      ...ranked(state).map((standing) => lineFor(standing, state.winner, yourSquad)),
    );
    this.#page.hidden = false;
    this.#leave.focus();
  }

  hide(): void {
    this.#page.hidden = true;
    this.#room = undefined;
  }
}

function titleFor(winner: number, yourSquad: number): string {
  if (winner === NOBODY) return "It's a draw";
  return winner === yourSquad ? "Your squad won!" : `${squadName(winner)} won`;
}

function reasonFor({ bases, winner }: MatchState, yourSquad: number): string {
  if (winner === NOBODY) return "Time ran out with nobody ahead.";
  const who = winner === yourSquad ? "you" : "they";
  if (buildingsOf(winner, bases).size === bases.length) return `Now ${who} hold every base.`;
  return `Time ran out, and ${who} were ahead.`;
}

/** The winner first, even if they won by taking every base and not by points. */
function ranked(state: MatchState): Standing[] {
  const isWinner = ({ squad }: Standing): number => Number(squad === state.winner);
  return standingsOf(state).sort((a, b) => isWinner(b) - isWinner(a) || byRank(a, b));
}

function lineFor(standing: Standing, winner: number, yourSquad: number): HTMLElement {
  const { squad, points, bases, names } = standing;
  const line = document.createElement("li");
  line.classList.toggle("winner", squad === winner);
  line.style.setProperty("--squad", css(squadColour(squad, yourSquad)));
  const title = document.createElement("h3");
  title.textContent = squad === yourSquad ? `${squadName(squad)} (you)` : squadName(squad);
  const people = document.createElement("p");
  people.textContent = names.join(", ");
  const score = document.createElement("strong");
  score.textContent = counted(points, "point");
  const held = document.createElement("span");
  held.textContent = counted(bases, "base");
  line.append(title, people, score, held);
  return line;
}
