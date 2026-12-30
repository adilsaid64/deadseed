import {
  type Area,
  BuildingKind,
  doorId,
  type GameMap,
  type Landmark,
  type Point,
  tuning,
} from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";
import type { Home } from "../online/self.ts";
import { find } from "../page.ts";

const NAMES: Readonly<Record<Landmark, string>> = {
  [BuildingKind.Hospital]: "hospital",
  [BuildingKind.Armoury]: "armoury",
  [BuildingKind.Garage]: "garage",
  [BuildingKind.RadioTower]: "radio tower",
};
const WELCOME_MS = 7000;
/** Long enough that a slow attack is one long warning, instead of many. */
const ALARM_MS = 6000;

interface WatchedDoor {
  readonly id: string;
  readonly middle: Point;
  health: number;
  alarmMsLeft: number;
}

/** Tells you which base is yours, and when something is happening to its doors. */
export class BaseNews {
  readonly #line = find("news", HTMLElement);
  readonly #states: MatchState["doors"];
  readonly #doors: readonly WatchedDoor[];
  #msLeft = 0;

  constructor(home: Home, map: GameMap, states: MatchState["doors"]) {
    this.#states = states;
    this.#doors = map.doors.flatMap((doorway, index) => {
      if (doorway.building !== home.index) return [];
      const id = doorId(index);
      const health = states.get(id)?.health ?? 100;
      return [{ id, middle: middleOf(doorway), health, alarmMsLeft: 0 }];
    });
    this.#tell(
      `Your base is the ${NAMES[home.kind]}. Its doors only open for your squad.`,
      WELCOME_MS,
    );
  }

  /** The middle of each door that is being damaged. */
  get alarms(): Point[] {
    return this.#doors.filter(({ alarmMsLeft }) => alarmMsLeft > 0).map(({ middle }) => middle);
  }

  update(elapsedMs: number): void {
    this.#msLeft -= elapsedMs;
    for (const door of this.#doors) {
      const health = this.#states.get(door.id)?.health ?? door.health;
      door.alarmMsLeft -= elapsedMs;
      if (health < door.health) {
        door.alarmMsLeft = ALARM_MS;
        const isBroken = health === 0;
        this.#tell(
          isBroken
            ? "A door of your base is broken for good!"
            : "A door of your base is being damaged!",
          ALARM_MS,
        );
      }
      door.health = health;
    }
    this.#line.hidden = this.#msLeft <= 0;
  }

  #tell(words: string, forMs: number): void {
    this.#msLeft = forMs;
    if (this.#line.textContent !== words) this.#line.textContent = words;
  }
}

function middleOf({ x, y, width, height }: Area): Point {
  const { tileSize } = tuning.world;
  return { x: (x + width / 2) * tileSize, y: (y + height / 2) * tileSize };
}
