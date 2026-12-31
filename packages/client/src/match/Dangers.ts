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

/** What a base of yours needs: zombies are coming, it is under attack, or you are losing it. */
export type Need = "protect" | "defend" | "save";

/** One of your bases that needs you. */
export interface Danger {
  readonly building: number;
  readonly need: Need;
  /** The middle of each of its doors that is being damaged. */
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
      const health = settings.doors.get(id)?.health ?? 100;
      const { building } = doorway;
      return { id, building, middle: middleOfArea(doorway), health, msLeft: 0 };
    });
  }

  update(elapsedMs: number): Danger[] {
    const { bases, squad, wave } = this.#settings;
    const own = buildingsOf(squad, bases);
    for (const door of this.#doors) this.#watch(door, own.has(door.building), elapsedMs);
    return [...bases].flatMap(({ building, holder, taker, isBeingTaken, zombies }) => {
      if (holder !== squad) return [];
      const doors = this.#doors
        .filter((door) => door.building === building && door.msLeft > 0)
        .map(({ middle }) => middle);
      const isTarget = wave.building === building;
      const isAttacked = doors.length > 0 || taker !== NOBODY || zombies > 0;
      const need = worst({ isBeingTaken, isAttacked, isTarget });
      return need ? [{ building, need, doors, secondsLeft: isTarget ? wave.secondsLeft : 0 }] : [];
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

interface Troubles {
  readonly isBeingTaken: boolean;
  readonly isAttacked: boolean;
  readonly isTarget: boolean;
}

function worst({ isBeingTaken, isAttacked, isTarget }: Troubles): Need | undefined {
  if (isBeingTaken) return "save";
  if (isAttacked) return "defend";
  return isTarget ? "protect" : undefined;
}
