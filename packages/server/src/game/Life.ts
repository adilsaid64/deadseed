import { Condition, countUp } from "@deadseed/shared";

/** The part of a person or zombie that this looks after. */
interface Living {
  condition: Condition;
  hits: number;
}

/**
 * The health of one person or zombie. This is the only place that changes anyone's condition, so
 * nobody can be up with no health, or dead with some left.
 */
export class Life {
  readonly #state: Living;
  readonly #mostHealth: number;
  #health: number;
  #ticksDead = 0;

  constructor(state: Living, mostHealth: number) {
    this.#state = state;
    this.#mostHealth = mostHealth;
    this.#health = mostHealth;
    state.condition = Condition.Up;
    state.hits = 0;
  }

  get health(): number {
    return this.#health;
  }

  get isFull(): boolean {
    return this.#health === this.#mostHealth;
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

  gain(health: number): void {
    if (this.isOver) return;
    this.#health = Math.min(this.#mostHealth, this.#health + health);
  }

  lose(damage: number): void {
    this.#health = Math.max(0, this.#health - damage);
    this.#state.hits = countUp(this.#state.hits);
    if (this.#health === 0) this.#state.condition = Condition.Dead;
  }

  startAgain(): void {
    this.#health = this.#mostHealth;
    this.#ticksDead = 0;
    this.#state.condition = Condition.Up;
  }
}
