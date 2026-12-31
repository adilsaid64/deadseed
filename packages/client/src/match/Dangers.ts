import {
  buildingsOf,
  doorId,
  type GameMap,
  middleOfArea,
  NOBODY,
  type Point,
} from "@deadseed/shared";
import type { BaseState, MatchState, WaveState } from "@deadseed/shared/messages";

/** Long enough that a slow attack on a door is one long warning, instead of many. */
const DOOR_WARNING_MS = 6000;

/** Less than any real health, so finding out how a door is never looks like damage. */
const UNKNOWN = 0;

/** What a base of yours needs: zombies are coming, it is under attack, or you are losing it. */
export type Need = "protect" | "defend" | "save";

/** One of your bases that needs you. */
export interface Danger {
  readonly building: number;
  readonly need: Need;
  /** The middle of each door that is being damaged. None once someone is past them, taking it. */
  readonly doors: readonly Point[];
  /** Until zombies set off to take it. 0 if they already have, or none are going to. */
  readonly secondsLeft: number;
}

interface WatchedDoor {
  readonly id: string;
  readonly building: number;
  readonly middle: Point;
  health: number;
  msLeft: number;
}

type WhatMatters = "building" | "holder" | "taker" | "isBeingTaken" | "zombies";

interface Settings {
  readonly map: GameMap;
  readonly squad: number;
  readonly bases: Iterable<Pick<BaseState, WhatMatters>>;
  /** You are only told about one that is after a base of yours. */
  readonly wave: Pick<WaveState, "building" | "secondsLeft">;
  readonly doors: Pick<MatchState["doors"], "get">;
}

/** Keeps track of which of your bases are being attacked, or are about to be. */
export class Dangers {
  readonly #settings: Settings;
  readonly #doors: readonly WatchedDoor[];

  constructor(settings: Settings) {
    this.#settings = settings;
    this.#doors = settings.map.doors.map((doorway, index) => {
      const id = doorId(index);
      const { building } = doorway;
      return { id, building, middle: middleOfArea(doorway), health: UNKNOWN, msLeft: 0 };
    });
  }

  update(elapsedMs: number): Danger[] {
    const { bases, squad, wave } = this.#settings;
    const own = buildingsOf(squad, bases);
    for (const door of this.#doors) this.#watch(door, own.has(door.building), elapsedMs);
    return [...bases].flatMap(({ building, holder, taker, isBeingTaken, zombies }): Danger[] => {
      if (holder !== squad) return [];
      const doors = this.#doors
        .filter((door) => door.building === building && door.msLeft > 0)
        .map(({ middle }) => middle);
      const isTarget = wave.building === building;
      const secondsLeft = isTarget ? wave.secondsLeft : 0;
      if (isBeingTaken) return [{ building, need: "save", doors: [], secondsLeft }];
      const isAttacked = doors.length > 0 || taker !== NOBODY || zombies > 0;
      if (isAttacked) return [{ building, need: "defend", doors, secondsLeft }];
      return isTarget ? [{ building, need: "protect", doors, secondsLeft }] : [];
    });
  }

  /** Damage from before a base was yours doesn't count. */
  #watch(door: WatchedDoor, isYours: boolean, elapsedMs: number): void {
    const health = this.#settings.doors.get(door.id)?.health ?? door.health;
    if (!isYours) door.msLeft = 0;
    else if (health < door.health) door.msLeft = DOOR_WARNING_MS;
    else door.msLeft -= elapsedMs;
    door.health = health;
  }
}
