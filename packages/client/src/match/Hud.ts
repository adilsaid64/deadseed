import { Condition, tuning } from "@deadseed/shared";
import type { MatchConnection } from "../online/connect.ts";
import { find } from "../page.ts";

/** The words and bars on top of the game. */
export class Hud {
  readonly #hud = find("hud", HTMLElement);
  readonly #code = find("shown-code", HTMLElement);
  readonly #playerCount = find("player-count", HTMLElement);
  readonly #connection = find("connection", HTMLElement);
  readonly #health = find("health", HTMLElement);
  readonly #healthBar = find("health-bar", HTMLElement);
  readonly #hurt = find("hurt", HTMLElement);
  readonly #died = find("died", HTMLElement);
  #lastHealth = 0;

  show(code: string, room: MatchConnection): void {
    this.#hud.hidden = false;
    this.#code.textContent = code;
    this.#lastHealth = 0;
    const update = (): void => this.#update(room);
    update();
    room.onStateChange(update);
    room.onDrop(() => {
      this.#connection.textContent = "Connection lost. Reconnecting…";
    });
    room.onReconnect(() => {
      this.#connection.textContent = "";
    });
  }

  hide(): void {
    this.#hud.hidden = true;
    this.#connection.textContent = "";
  }

  #update({ state, sessionId }: MatchConnection): void {
    const { playerCount, players } = state;
    this.#playerCount.textContent =
      playerCount === 1 ? "Just you so far" : `${playerCount} players here`;

    const own = players.get(sessionId);
    if (!own) return;
    const { health, condition } = own;
    this.#died.hidden = condition !== Condition.Dead;
    if (health === this.#lastHealth) return;
    this.#health.textContent = String(health);
    this.#healthBar.style.width = `${(health / tuning.player.mostHealth) * 100}%`;
    if (health < this.#lastHealth) {
      this.#hurt.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: "ease-out" });
    }
    this.#lastHealth = health;
  }
}
