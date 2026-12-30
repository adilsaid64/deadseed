import { Gun, type Point, tuning } from "@deadseed/shared";
import { PlayerState } from "@deadseed/shared/messages";
import { Life } from "./Life.ts";
import { survival } from "./tuning.ts";

interface Beginning extends Point {
  readonly coat: number;
}

/** One player, and what the server remembers about them. Browsers are only ever sent `state`. */
export class Survivor {
  readonly state = new PlayerState();
  readonly #life = new Life(this.state, tuning.player.mostHealth);
  /** Steps they have earned but not used yet. */
  ticksOwed = 0;
  #safeTicks = 0;

  constructor({ x, y, coat }: Beginning) {
    this.state.assign({
      x,
      y,
      aim: 0,
      coat,
      health: this.#life.health,
      headingX: 1,
      headingY: 0,
      dashTicksLeft: 0,
      dashCooldownTicks: 0,
      gun: Gun.Pistol,
      shotCooldownTicks: 0,
      shots: 0,
    });
  }

  get isAlive(): boolean {
    return !this.#life.isOver;
  }

  get canReturn(): boolean {
    return this.#life.isOver && this.#life.ticksDead >= survival.ticksDead;
  }

  countTick(): void {
    if (this.#safeTicks > 0) this.#safeTicks--;
    this.#life.countTick();
  }

  hurt(damage: number): void {
    if (this.#life.isOver || this.#safeTicks > 0) return;
    this.#safeTicks = survival.safeTicksAfterBite;
    this.#life.lose(damage);
    this.state.health = this.#life.health;
    if (this.#life.isOver) this.state.dashTicksLeft = 0;
  }

  returnAt({ x, y }: Point): void {
    this.#life.startAgain();
    this.state.assign({ x, y, health: this.#life.health });
    this.#safeTicks = survival.safeTicksAfterReturning;
  }
}
