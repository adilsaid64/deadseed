import {
  buildingsOf,
  doorId,
  type GameMap,
  middleOfArea,
  NOBODY,
  type Point,
} from "@deadseed/shared";
import type { BaseState, MatchState } from "@deadseed/shared/messages";
import { find, write } from "../page.ts";
import { baseName, squadName } from "./names.ts";

/** News never hides anything that matters more. */
const Importance = { Welcome: 0, Door: 1, Base: 2 } as const;
type Importance = (typeof Importance)[keyof typeof Importance];

const WELCOME_MS = 7000;
/** Long enough that a slow attack is one long warning, instead of many. */
const ALARM_MS = 6000;

interface WatchedDoor {
  readonly id: string;
  readonly building: number;
  readonly middle: Point;
  health: number;
  alarmMsLeft: number;
}

interface WatchedBase {
  readonly state: BaseState;
  readonly name: string;
  readonly middle: Point;
  holder: number;
  taken: number;
}

interface Settings {
  readonly map: GameMap;
  readonly squad: number;
  readonly bases: MatchState["bases"];
  readonly doors: MatchState["doors"];
}

/** Tells you which bases are yours, and when something happens to one. */
export class BaseNews {
  readonly #line = find("news", HTMLElement);
  readonly #squad: number;
  readonly #states: MatchState["doors"];
  readonly #bases: readonly WatchedBase[];
  readonly #doors: readonly WatchedDoor[];
  #msLeft = 0;
  #importance: Importance = Importance.Welcome;

  constructor({ map, squad, bases, doors }: Settings) {
    this.#squad = squad;
    this.#states = doors;
    this.#bases = [...bases].map((state) => ({
      state,
      name: baseName(map, state.building),
      middle: middleOfBuilding(map, state.building),
      holder: state.holder,
      taken: state.taken,
    }));
    this.#doors = map.doors.map((doorway, index) => {
      const id = doorId(index);
      const health = doors.get(id)?.health ?? 100;
      const { building } = doorway;
      return { id, building, middle: middleOfArea(doorway), health, alarmMsLeft: 0 };
    });
    const own = this.#bases.filter(({ holder }) => holder === squad).map(({ name }) => name);
    this.#tell(
      own.length > 0
        ? `Your base is the ${own.join(" and the ")}. Its doors only open for your squad.`
        : "Your squad has no base. Get into one, clear it out and stay inside to take it.",
      WELCOME_MS,
      Importance.Welcome,
    );
  }

  /** Where your doors are being damaged, and your bases taken. */
  get alarms(): Point[] {
    const doors = this.#doors.filter(({ alarmMsLeft }) => alarmMsLeft > 0);
    const bases = this.#bases.filter(({ state }) => this.#isBeingLost(state));
    return [...doors, ...bases].map(({ middle }) => middle);
  }

  update(elapsedMs: number): void {
    this.#msLeft -= elapsedMs;
    const own = buildingsOf(
      this.#squad,
      this.#bases.map(({ state }) => state),
    );
    for (const door of this.#doors) this.#watchDoor(door, own.has(door.building), elapsedMs);
    for (const base of this.#bases) this.#watchBase(base);
    this.#line.hidden = this.#msLeft <= 0;
  }

  #watchDoor(door: WatchedDoor, isYours: boolean, elapsedMs: number): void {
    const health = this.#states.get(door.id)?.health ?? door.health;
    door.alarmMsLeft = isYours ? door.alarmMsLeft - elapsedMs : 0;
    if (isYours && health < door.health) {
      door.alarmMsLeft = ALARM_MS;
      const name = this.#bases.find(({ state }) => state.building === door.building)?.name;
      const isBroken = health === 0;
      this.#tell(
        `A door of your ${name} is ${isBroken ? "broken" : "being damaged"}!`,
        ALARM_MS,
        Importance.Door,
      );
    }
    door.health = health;
  }

  #watchBase(base: WatchedBase): void {
    const { name, state } = base;
    // It also counts down, once they have gone.
    if (this.#isBeingLost(state) && state.taken > base.taken) {
      this.#tell(`${squadName(state.taker)} is taking your ${name}!`, ALARM_MS, Importance.Base);
    }
    if (state.holder !== base.holder && state.holder !== NOBODY) {
      this.#tell(this.#changeOf(base), ALARM_MS, Importance.Base);
    }
    base.holder = state.holder;
    base.taken = state.taken;
  }

  /** Who has a base now, and what that means for you. */
  #changeOf({ holder, name, state }: WatchedBase): string {
    if (state.holder === this.#squad) {
      return `You have the ${name}! Its doors are fixed, and only open for your squad.`;
    }
    const newHolder = squadName(state.holder);
    if (holder === this.#squad) return `You lost the ${name} to ${newHolder.toLowerCase()}!`;
    return `${newHolder} has the ${name}.`;
  }

  #isBeingLost({ holder, taker }: BaseState): boolean {
    return holder === this.#squad && taker !== NOBODY;
  }

  #tell(words: string, forMs: number, importance: Importance): void {
    if (this.#msLeft > 0 && importance < this.#importance) return;
    this.#importance = importance;
    this.#msLeft = forMs;
    write(this.#line, words);
  }
}

function middleOfBuilding(map: GameMap, index: number): Point {
  const building = map.buildings[index];
  if (!building) throw new Error("The map has no such building");
  return middleOfArea(building);
}
