import { buildingsOf, Condition, tuning } from "@deadseed/shared";
import { paintScreenBlood } from "../art/screenBlood.ts";
import type { MatchConnection } from "../online/connect.ts";
import { findPlayingSelf } from "../online/self.ts";
import { find, write } from "../page.ts";
import { Scoreboard } from "./Scoreboard.ts";

/** Below this much health, the screen starts to show it. */
const LOW_HEALTH = tuning.player.mostHealth / 2;
/** One heartbeat, when health first gets low and when it has almost gone. */
const HEARTBEAT_MS = { slowest: 1400, fastest: 550 };

const DIED = "You died. You'll be back in your base soon, unless an enemy is inside.";
const DIED_WITHOUT_BASE =
  "You died, and your squad has no base. You'll be back at the edge of the map soon.";

/** The words and bars on top of the game. */
export class Hud {
  readonly #hud = find("hud", HTMLElement);
  readonly #code = find("shown-code", HTMLElement);
  readonly #playerCount = find("player-count", HTMLElement);
  readonly #connection = find("connection", HTMLElement);
  readonly #health = find("health", HTMLElement);
  readonly #healthBar = find("health-bar", HTMLElement);
  readonly #hurt = find("hurt", HTMLElement);
  readonly #lowHealth = find("low-health", HTMLElement);
  readonly #screenBlood = find("screen-blood", HTMLCanvasElement);
  readonly #died = find("died", HTMLElement);
  readonly #scoreboard = new Scoreboard();
  #lastHealth = 0;

  constructor() {
    // Also runs when the canvas first appears.
    new ResizeObserver(() => paintScreenBlood(this.#screenBlood)).observe(this.#screenBlood);
  }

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

  #update(room: MatchConnection): void {
    const { size } = room.state.roster;
    this.#playerCount.textContent = size === 1 ? "Just you so far" : `${size} players here`;

    const self = findPlayingSelf(room);
    if (!self) return;
    const { squad } = self.member;
    this.#scoreboard.show(room.state, squad);
    const { health, condition } = self.player;
    const hasBase = buildingsOf(squad, room.state.bases).size > 0;
    write(this.#died, hasBase ? DIED : DIED_WITHOUT_BASE);
    this.#died.hidden = condition !== Condition.Dead;
    if (health === this.#lastHealth) return;
    this.#health.textContent = String(health);
    this.#healthBar.style.width = `${(health / tuning.player.mostHealth) * 100}%`;
    this.#showLowHealth(health);
    if (health < this.#lastHealth) {
      this.#hurt.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: "ease-out" });
    }
    this.#lastHealth = health;
  }

  /** The closer to death, the more blood there is and the faster your heart beats. */
  #showLowHealth(health: number): void {
    const danger = Math.max(0, 1 - health / LOW_HEALTH);
    const { slowest, fastest } = HEARTBEAT_MS;
    this.#screenBlood.style.opacity = String(danger);
    this.#lowHealth.style.opacity = String(danger);
    this.#lowHealth.style.setProperty("--heartbeat", `${slowest - (slowest - fastest) * danger}ms`);
    this.#lowHealth.classList.toggle("beating", danger > 0 && health > 0);
  }
}
