import {
  type Area,
  canSee,
  contains,
  type Doorway,
  distanceToArea,
  doorId,
  type GameMap,
  nextRepair,
  type Point,
  setDoor,
  tuning,
  type Viewer,
} from "@deadseed/shared";
import { DoorState, type MatchState } from "@deadseed/shared/messages";
import type { Survivor } from "./Survivor.ts";
import { fairness, doors as rules } from "./tuning.ts";
import { tilesIn } from "./world/grid.ts";

const { tileSize } = tuning.world;
const { bodyRadius } = tuning.player;

interface Door {
  readonly doorway: Doorway;
  readonly state: DoorState;
  health: number;
  isBeingRepaired: boolean;
  ticksLeftOpen: number;
}

/**
 * The doors of every base. They open for the squad that lives there, and shut again behind them.
 */
export class Doors {
  readonly #map: GameMap;
  readonly #states: MatchState["doors"];
  readonly #doors: readonly Door[];

  constructor(map: GameMap, states: MatchState["doors"]) {
    this.#map = map;
    this.#states = states;
    this.#doors = map.doors.map((doorway, index) => {
      const state = new DoorState().assign({ health: 100, isOpen: false });
      states.set(doorId(index), state);
      return { doorway, state, health: rules.health, isBeingRepaired: false, ticksLeftOpen: 0 };
    });
  }

  /** Opens each door for those walking into it, and shuts it behind them. Nobody can be caught in one, whoever they are. */
  step(people: readonly Survivor[], zombies: readonly Point[]): void {
    const bodies = [...people.map(({ state }) => state), ...zombies];
    for (const door of this.#doors) {
      if (door.isBeingRepaired) this.#setHealth(door, door.health + rules.repairedPerTick);
      door.isBeingRepaired = false;
      if (isBroken(door)) continue;
      const isWanted = people.some((person) => isWalkingInto(person, door));
      door.ticksLeftOpen = isWanted ? rules.staysOpenForTicks : door.ticksLeftOpen - 1;
      const isBlocked =
        door.state.isOpen && bodies.some((body) => distanceToArea(body, door.doorway) < bodyRadius);
      this.#setOpen(door, door.ticksLeftOpen > 0 || isBlocked);
    }
  }

  /** Works on whichever door is in reach, if any needs it. */
  repair({ base, state }: Survivor): void {
    const { doors } = this.#map;
    const next = nextRepair(state, base.index, doors, this.#states);
    const door = next === undefined ? undefined : this.#doors[next];
    if (door) door.isBeingRepaired = true;
  }

  /** Returns whether there was a shut door there to damage. */
  damageAt({ x, y }: Point, damage: number): boolean {
    const [tileX, tileY] = [Math.floor(x / tileSize), Math.floor(y / tileSize)];
    const door = this.#doors.find(({ doorway }) => contains(doorway, tileX, tileY));
    if (!door || door.state.isOpen) return false;
    this.#setHealth(door, door.health - damage);
    return true;
  }

  /** The doors that someone may be told about: those of their own base, and any they can see. */
  knownTo(viewer: Viewer, home: number): Set<DoorState> {
    const known = this.#doors.filter(
      ({ doorway }) => doorway.building === home || isInSight(this.#map, viewer, doorway),
    );
    return new Set(known.map(({ state }) => state));
  }

  #setHealth(door: Door, health: number): void {
    door.health = Math.max(0, Math.min(rules.health, health));
    door.state.health = percentOf(door.health);
    if (isBroken(door)) this.#setOpen(door, true);
  }

  #setOpen({ doorway, state }: Door, isOpen: boolean): void {
    if (state.isOpen === isOpen) return;
    state.isOpen = isOpen;
    setDoor(this.#map, doorway, isOpen);
  }
}

/** Only a broken door is at 0, and only a sound one at 100, so any damage at all can be repaired. */
function percentOf(health: number): number {
  if (health === 0 || health === rules.health) return (health / rules.health) * 100;
  return Math.max(1, Math.floor((health / rules.health) * 100));
}

function isBroken({ health }: Door): boolean {
  return health === 0;
}

/** Standing beside a door, or walking past, leaves it shut. */
function isWalkingInto({ base, state, walking }: Survivor, { doorway }: Door): boolean {
  if (base.index !== doorway.building) return false;
  const ahead = {
    x: state.x + walking.x * rules.opensAhead,
    y: state.y + walking.y * rules.opensAhead,
  };
  return distanceToArea(ahead, doorway) < bodyRadius;
}

/** A shut door blocks the view of itself, so this looks for the ground on either side of it. */
function isInSight(map: GameMap, viewer: Viewer, area: Area): boolean {
  const isAcross = area.width > area.height;
  return [...tilesIn(area)].some(([x, y]) =>
    [-1, 1].some((side) => {
      const beside = isAcross ? { x, y: y + side } : { x: x + side, y };
      const middle = { x: (beside.x + 0.5) * tileSize, y: (beside.y + 0.5) * tileSize };
      return canSee(viewer, middle, map, fairness.earlySend);
    }),
  );
}
