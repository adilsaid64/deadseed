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

/** One of your bases that needs you. */
export interface Danger {
  readonly building: number;
  /** The middle of each of its doors that is being damaged. */
  readonly doors: readonly Point[];
  /** Until zombies set off to take it. 0 if they already have, or if it is something else. */
  readonly secondsLeft: number;
}

interface WatchedDoor {
  readonly id: string;
  readonly building: number;
  readonly middle: Point;
  health: number;
  msLeft: number;
}

interface Settings {
  readonly map: GameMap;
  readonly squad: number;
  readonly bases: Iterable<Pick<BaseState, "building" | "holder" | "taker">>;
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
    return [...bases].flatMap(({ building, holder, taker }) => {
      if (holder !== squad) return [];
      const doors = this.#doors
        .filter((door) => door.building === building && door.msLeft > 0)
        .map(({ middle }) => middle);
      const isTarget = wave.building === building;
      if (!isTarget && taker === NOBODY && doors.length === 0) return [];
      return [{ building, doors, secondsLeft: isTarget ? wave.secondsLeft : 0 }];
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
