import type { PlayerStats } from "@deadseed/shared/lobby";
import { find } from "../page.ts";
import { inWords } from "./duration.ts";

/** What you have done in every match so far. */
export class StatsPanel {
  readonly #panel = find("stats", HTMLElement);
  readonly #matches = find("stat-matches", HTMLElement);
  readonly #kills = find("stat-kills", HTMLElement);
  readonly #deaths = find("stat-deaths", HTMLElement);
  readonly #alive = find("stat-alive", HTMLElement);
  readonly #best = find("stat-best", HTMLElement);

  hide(): void {
    this.#panel.hidden = true;
  }

  /** Stays hidden for anyone who hasn't played yet. */
  show({ matches, kills, deaths, secondsAlive, bestScore }: PlayerStats): void {
    this.#panel.hidden = matches === 0;
    this.#matches.textContent = String(matches);
    this.#kills.textContent = String(kills);
    this.#deaths.textContent = String(deaths);
    this.#alive.textContent = inWords(secondsAlive);
    this.#best.textContent = String(bestScore);
  }
}
