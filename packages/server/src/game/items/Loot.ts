import { randomBytes } from "node:crypto";
import {
  canSee,
  type GameMap,
  isAmmo,
  isBlocked,
  nextPickUp,
  type Point,
  type Random,
} from "@deadseed/shared";
import { GroundItemState, type MatchState, type PlayerState } from "@deadseed/shared/messages";
import { fairness, finds, loot } from "../tuning.ts";
import type { Bag } from "./Bag.ts";
import type { Pouch } from "./Pouch.ts";
import type { Stack } from "./Stack.ts";
import { type Find, stockBuildings } from "./stockBuildings.ts";

interface Settings {
  readonly map: GameMap;
  /** Where to put what browsers may be sent. */
  readonly states: MatchState["groundItems"];
  /** Must be secret, or someone could work out where everything is. */
  readonly random: Random;
}

/** A place that is filled again after what was there gets taken. */
interface Spot extends Find {
  id: string;
  ticksEmpty: number;
}

/** Everything lying on the ground. */
export class Loot {
  readonly #settings: Settings;
  readonly #spots: Spot[];

  constructor(settings: Settings) {
    this.#settings = settings;
    this.#spots = stockBuildings(settings.map, settings.random).map((find) => ({
      ...find,
      id: this.#place(find.stack, find),
      ticksEmpty: 0,
    }));
  }

  step(people: readonly PlayerState[]): void {
    for (const spot of this.#spots) {
      if (!finds[spot.stack.item].comesBack || this.#settings.states.has(spot.id)) continue;
      spot.ticksEmpty++;
      if (spot.ticksEmpty < loot.ticksToRefill || this.#isSeen(spot, people)) continue;
      spot.id = this.#place(spot.stack, spot);
      spot.ticksEmpty = 0;
    }
  }

  /** Moves what is next into their bag. If that means a swap, what they were holding is left there. */
  pickUp(person: PlayerState, bag: Bag): void {
    const { map, states } = this.#settings;
    const next = nextPickUp(map, person, states);
    if (!next) return;
    const { x, y } = next.thing;
    states.delete(next.id);
    const swapped = bag.add(next.item);
    if (swapped) this.#place({ item: swapped, count: 1 }, { x, y });
  }

  /** Moves any ammo they are walking over into their pouch. What doesn't fit stays there. */
  collectAmmo({ x, y }: Point, pouch: Pouch): void {
    const { states } = this.#settings;
    for (const [id, pile] of states) {
      const { item } = pile;
      if (!isAmmo(item) || Math.hypot(pile.x - x, pile.y - y) > loot.collectsWithin) continue;
      const taken = pouch.add(item, pile.count);
      if (taken === pile.count) states.delete(id);
      else if (taken > 0) pile.count -= taken;
    }
  }

  /** Lands by their feet, spread out so that each can be seen. */
  drop(stacks: readonly Stack[], { x, y }: Point): void {
    const { map, random } = this.#settings;
    const turn = random() * Math.PI * 2;
    stacks.forEach((stack, index) => {
      const angle = turn + (index / stacks.length) * Math.PI * 2;
      const place = {
        x: x + Math.cos(angle) * loot.dropsWithin,
        y: y + Math.sin(angle) * loot.dropsWithin,
      };
      this.#place(stack, isBlocked(map, place.x, place.y) ? { x, y } : place);
    });
  }

  #place({ item, count }: Stack, { x, y }: Point): string {
    // Not made from the secret seed, because browsers see these and could work back to it.
    const id = randomBytes(6).toString("base64url");
    this.#settings.states.set(id, new GroundItemState().assign({ item, count, x, y }));
    return id;
  }

  #isSeen(place: Point, people: readonly PlayerState[]): boolean {
    return people.some((person) => canSee(person, place, this.#settings.map, fairness.earlySend));
  }
}
