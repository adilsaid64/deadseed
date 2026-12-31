import {
  buildingsOf,
  doorId,
  type GameMap,
  middleOfArea,
  NOBODY,
  type Point,
} from "@deadseed/shared";
import type { BaseState, MatchState, SquadState, WaveState } from "@deadseed/shared/messages";
import { find, write } from "../page.ts";
import { baseName, counted, sideName } from "./names.ts";

/** News never hides anything that matters more. */
const Importance = { Welcome: 0, Door: 1, Wave: 2, Base: 3 } as const;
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
  readonly squads: MatchState["squads"];
  readonly bases: MatchState["bases"];
  readonly wave: WaveState;
  readonly doors: MatchState["doors"];
}

/** Tells you which bases are yours, and what is happening to any of them. */
export class BaseNews {
  readonly #line = find("news", HTMLElement);
  readonly #squad: number;
  readonly #states: MatchState["doors"];
  readonly #bases: readonly WatchedBase[];
  readonly #wave: WaveState;
  readonly #own: SquadState | undefined;
  #wavesBeaten: number;
  #target = NOBODY;
  #secondsToWave = 0;
  readonly #doors: readonly WatchedDoor[];
  #msLeft = 0;
  #importance: Importance = Importance.Welcome;

  constructor({ map, squad, squads, bases, wave, doors }: Settings) {
    this.#squad = squad;
    this.#states = doors;
    this.#wave = wave;
    this.#own = squads[squad];
    this.#wavesBeaten = this.#own?.wavesBeaten ?? 0;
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

  /** Where your doors are being damaged, and your bases attacked or taken. */
  get alarms(): Point[] {
    const doors = this.#doors.filter(({ alarmMsLeft }) => alarmMsLeft > 0);
    const bases = this.#bases.filter(({ state }) => this.#isInDanger(state));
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
    this.#watchWave();
    this.#line.hidden = this.#msLeft <= 0;
  }

  #watchDoor(door: WatchedDoor, isYours: boolean, elapsedMs: number): void {
    const health = this.#states.get(door.id)?.health ?? door.health;
    door.alarmMsLeft = isYours ? door.alarmMsLeft - elapsedMs : 0;
    if (isYours && health < door.health) {
      door.alarmMsLeft = ALARM_MS;
      const name = this.#baseAt(door.building)?.name;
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
      this.#tell(`${sideName(state.taker)} is taking your ${name}!`, ALARM_MS, Importance.Base);
    }
    if (state.holder !== base.holder) {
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
    const newHolder = sideName(state.holder);
    if (holder === this.#squad) return `You lost the ${name} to ${newHolder.toLowerCase()}!`;
    return `${newHolder} has the ${name}.`;
  }

  /** Your own counts down. You only hear once about someone else's. */
  #watchWave(): void {
    const { building, secondsLeft } = this.#wave;
    const isNew = building !== this.#target;
    const base = this.#baseAt(building);
    if (base?.state.holder === this.#squad && (isNew || secondsLeft !== this.#secondsToWave)) {
      const when = secondsLeft > 0 ? `coming in ${counted(secondsLeft, "second")}` : "on the way";
      this.#tell(`Zombies are ${when} to take your ${base.name}!`, ALARM_MS, Importance.Wave);
    } else if (base && isNew) {
      const whose = `${sideName(base.state.holder)}'s ${base.name}`;
      this.#tell(`Zombies are coming for ${whose}.`, ALARM_MS, Importance.Wave);
    }
    this.#target = building;
    this.#secondsToWave = secondsLeft;
    const { wavesBeaten = 0 } = this.#own ?? {};
    if (wavesBeaten > this.#wavesBeaten) {
      this.#tell("You beat the wave! Bonus points.", ALARM_MS, Importance.Wave);
    }
    this.#wavesBeaten = wavesBeaten;
  }

  #baseAt(building: number): WatchedBase | undefined {
    return this.#bases.find(({ state }) => state.building === building);
  }

  #isInDanger(state: BaseState): boolean {
    const isTarget = state.building === this.#wave.building && state.holder === this.#squad;
    return isTarget || this.#isBeingLost(state);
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
