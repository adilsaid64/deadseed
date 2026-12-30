import { Condition } from "@deadseed/shared";

/**
 * The health of one person or zombie. This is the only place that changes anyone's condition, so
 * nobody can be up with no health, or dead with some left.
 */
export class Life {
  readonly #state: { condition: Condition };
  readonly #mostHealth: number;
  #health: number;
  #ticksDead = 0;

  constructor(state: { condition: Condition }, mostHealth: number) {
    this.#state = state;
    this.#mostHealth = mostHealth;
    this.#health = mostHealth;
    state.condition = Condition.Up;
  }

  get health(): number {
    return this.#health;
  }

  get isOver(): boolean {
    return this.#state.condition === Condition.Dead;
  }

  /** How long they have been dead. */
  get ticksDead(): number {
    return this.#ticksDead;
  }

  countTick(): void {
    if (this.isOver) this.#ticksDead++;
  }

  lose(damage: number): void {
    this.#health = Math.max(0, this.#health - damage);
    if (this.#health === 0) this.#state.condition = Condition.Dead;
  }

  startAgain(): void {
    this.#health = this.#mostHealth;
    this.#ticksDead = 0;
    this.#state.condition = Condition.Up;
  }
}
