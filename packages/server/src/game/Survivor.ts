import {
  type Area,
  type Gun,
  Item,
  isHealer,
  type PlayerInput,
  type Point,
  stanceAt,
  type TileGrid,
  takeTurn,
  tuning,
} from "@deadseed/shared";
import { PlayerState } from "@deadseed/shared/messages";
import { Bag } from "./items/Bag.ts";
import { Pouch } from "./items/Pouch.ts";
import type { Stack } from "./items/Stack.ts";
import { Life } from "./Life.ts";
import type { Shootable } from "./shoot.ts";
import { newTally, type Tally } from "./Tally.ts";
import { damageShareToPeople, healing, survival } from "./tuning.ts";

const STILL: Point = { x: 0, y: 0 };

interface Beginning extends Point {
  /** Settled for good once they are out in the world. */
  readonly squad: number;
  /** What their squad had before they came, which they can't take credit for. */
  readonly pointsBefore: number;
  /** Called the moment they die. */
  readonly onDeath: (survivor: Survivor) => void;
}

/** What everyone starts with, and comes back with. */
const STARTING_ITEM = Item.Pistol;

/** One player, and what the server remembers about them. Browsers are only ever sent `state`. */
export class Survivor implements Shootable {
  readonly state = new PlayerState();
  readonly squad: number;
  readonly pointsBefore: number;
  readonly hitRadius = tuning.player.hitRadius;
  readonly bag: Bag;
  readonly pouch = new Pouch(this.state);
  readonly #life = new Life(this.state, tuning.player.mostHealth);
  /** Which way they are walking, one long. 0, 0 while they aren't. */
  walking: Point = STILL;
  /** Steps they have earned but not used yet. */
  ticksOwed = 0;
  readonly #onDeath: Beginning["onDeath"];
  #safeTicks: number = survival.safeTicksAfterArriving;
  #ticksUntilNextBite = 0;
  #tally = newTally();

  constructor({ x, y, squad, pointsBefore, onDeath }: Beginning) {
    this.squad = squad;
    this.pointsBefore = pointsBefore;
    this.#onDeath = onDeath;
    this.state.assign({
      x,
      y,
      aim: 0,
      health: this.#life.health,
      headingX: 1,
      headingY: 0,
      dashTicksLeft: 0,
      dashCooldownTicks: 0,
      shotCooldownTicks: 0,
      shots: 0,
      slot: 0,
      holding: Item.Nothing,
      lightGained: 0,
      heavyGained: 0,
      shellsGained: 0,
      lightFired: 0,
      heavyFired: 0,
      shellsFired: 0,
      healingTicks: 0,
    });
    this.bag = new Bag(this.state);
    this.bag.add(STARTING_ITEM);
  }

  get isAlive(): boolean {
    return !this.#life.isOver;
  }

  /** How long they have been dead. Nothing while they aren't. */
  get ticksDead(): number {
    return this.#life.isOver ? this.#life.ticksDead : 0;
  }

  countTick(): void {
    this.walking = STILL;
    if (this.#safeTicks > 0) this.#safeTicks--;
    if (this.#ticksUntilNextBite > 0) this.#ticksUntilNextBite--;
    this.#life.countTick();
    if (this.isAlive) this.#tally.ticksAlive++;
  }

  /** However many zombies are biting, only one at a time counts. */
  bite(damage: number): void {
    if (this.#ticksUntilNextBite > 0) return;
    this.#ticksUntilNextBite = survival.safeTicksAfterBite;
    this.#hurt(damage);
  }

  beShot(damage: number): void {
    this.#hurt(Math.round(damage * damageShareToPeople));
  }

  countKill(): void {
    this.#tally.kills++;
  }

  /** What they have done since this was last asked for. */
  takeTally(): Tally {
    const tally = this.#tally;
    this.#tally = newTally();
    return tally;
  }

  /** Everything they do in one tick by themselves. Returns the gun they fired, if they did. */
  act(input: PlayerInput, map: TileGrid, openDoors: readonly Area[] = []): Gun | undefined {
    this.walking = this.isAlive ? directionOf(input) : STILL;
    const fired = takeTurn(this.state, input, map, this.state, openDoors);
    this.#heal(input, map);
    return fired;
  }

  /**
   * Empties their bag and pouch, for when they die or leave. Not what everyone starts with, or
   * dying over and over would cover the ground in it.
   */
  loseEverything(): Stack[] {
    const items = this.bag.empty().filter((item) => item !== STARTING_ITEM);
    return [...items.map((item) => ({ item, count: 1 })), ...this.pouch.empty()];
  }

  returnAt({ x, y }: Point): void {
    this.#life.startAgain();
    this.state.assign({ x, y, health: this.#life.health });
    this.bag.add(STARTING_ITEM);
    this.#safeTicks = survival.safeTicksAfterArriving;
  }

  #hurt(damage: number): void {
    if (this.#life.isOver || this.#safeTicks > 0) return;
    this.#life.lose(damage);
    this.state.health = this.#life.health;
    this.state.healingTicks = 0;
    if (!this.#life.isOver) return;
    this.state.dashTicksLeft = 0;
    this.#tally.deaths++;
    this.#onDeath(this);
  }

  /** Heals for one tick, if what they hold can. Stopping means starting again. */
  #heal({ use, repair }: PlayerInput, map: TileGrid): void {
    const { holding } = this.state;
    const { stances } = tuning.player;
    const canHeal =
      use &&
      !repair &&
      this.isAlive &&
      !this.#life.isFull &&
      stances[stanceAt(map, this.state)].canUseItems;
    if (!canHeal || !isHealer(holding)) {
      this.state.healingTicks = 0;
      return;
    }
    this.state.healingTicks++;
    if (this.state.healingTicks < tuning.items[holding].ticksToUse) return;
    this.state.healingTicks = 0;
    this.bag.takeFromHands();
    this.#life.gain(healing[holding]);
    this.state.health = this.#life.health;
  }
}

function directionOf({ moveX, moveY }: PlayerInput): Point {
  const length = Math.hypot(moveX, moveY);
  return length === 0 ? STILL : { x: moveX / length, y: moveY / length };
}
