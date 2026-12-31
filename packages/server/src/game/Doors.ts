import {
  type Area,
  canSee,
  contains,
  type Doorway,
  distanceToArea,
  doorId,
  type GameMap,
  middleOfTile,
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
  /** How many ticks of repair it can still take. Slow phones send several at once. */
  repairsOwed: number;
  ticksLeftOpen: number;
  /** How long it has been broken with no enemy near its base. */
  ticksSafe: number;
}

interface Holdings {
  /** The buildings that a squad holds. */
  of(squad: number): ReadonlySet<number>;
  /** Those whose doors open for it. */
  openTo(squad: number): ReadonlySet<number>;
}

/**
 * The doors of every base. They open for the squad that holds it, or for anyone if
 * nobody does, and shut again behind them. A broken one is replaced once its base is safe.
 */
export class Doors {
  readonly #map: GameMap;
  readonly #bases: Holdings;
  readonly #states: MatchState["doors"];
  readonly #doors: readonly Door[];

  constructor(map: GameMap, states: MatchState["doors"], bases: Holdings) {
    this.#map = map;
    this.#bases = bases;
    this.#states = states;
    this.#doors = map.doors.map((doorway, index) => {
      const state = new DoorState().assign({ health: 100, isOpen: false });
      states.set(doorId(index), state);
      return {
        doorway,
        state,
        health: rules.health,
        repairsOwed: 1,
        ticksLeftOpen: 0,
        ticksSafe: 0,
      };
    });
  }

  /**
   * Opens each door for those walking into it, and shuts it behind them. Nobody can be caught in
   * one, whoever they are.
   */
  step(people: readonly Survivor[], zombies: readonly Point[]): void {
    const bodies = [...people.map(({ state }) => state), ...zombies];
    for (const door of this.#doors) {
      door.repairsOwed = Math.min(door.repairsOwed + 1, fairness.catchUpTicks);
      if (isBroken(door)) {
        this.#replaceOnceSafe(door, people, zombies);
        continue;
      }
      const isWanted = people.some((person) => this.#isWalkingInto(person, door));
      door.ticksLeftOpen = isWanted ? rules.staysOpenForTicks : door.ticksLeftOpen - 1;
      const isBlocked =
        door.state.isOpen && bodies.some((body) => distanceToArea(body, door.doorway) < bodyRadius);
      this.#setOpen(door, door.ticksLeftOpen > 0 || isBlocked);
    }
  }

  /** One tick of work on whichever door is in reach, if any needs it. More hands are no faster. */
  repair({ squad, state }: Survivor): void {
    const { doors } = this.#map;
    const next = nextRepair(state, this.#bases.of(squad), doors, this.#states);
    const door = next === undefined ? undefined : this.#doors[next];
    if (!door || door.repairsOwed === 0) return;
    door.repairsOwed--;
    this.#setHealth(door, door.health + rules.repairedPerTick);
  }

  /** Returns whether there was a shut door there to damage. */
  damageAt({ x, y }: Point, damage: number): boolean {
    const [tileX, tileY] = [Math.floor(x / tileSize), Math.floor(y / tileSize)];
    const door = this.#doors.find(({ doorway }) => contains(doorway, tileX, tileY));
    if (!door || door.state.isOpen) return false;
    this.#setHealth(door, door.health - damage);
    return true;
  }

  /** Puts new doors on a building, as strong as ever. */
  replace(building: number): void {
    for (const door of this.#doors) {
      if (door.doorway.building === building) this.#setHealth(door, rules.health);
    }
  }

  /** The doors that someone may be told about: those of their squad, and any they can see. */
  knownTo({ squad, state }: Survivor): Set<DoorState> {
    const own = this.#bases.of(squad);
    const known = this.#doors.filter(
      ({ doorway }) => own.has(doorway.building) || isInSight(this.#map, state, doorway),
    );
    return new Set(known.map(({ state }) => state));
  }

  #replaceOnceSafe(door: Door, people: readonly Survivor[], zombies: readonly Point[]): void {
    const { building } = door.doorway;
    const enemies = people.filter(({ squad }) => !this.#bases.of(squad).has(building));
    const isSafe = [...enemies.map(({ state }) => state), ...zombies].every(
      (enemy) => !this.#isNear(building, enemy),
    );
    door.ticksSafe = isSafe ? door.ticksSafe + 1 : 0;
    if (door.ticksSafe >= rules.safeForTicks) this.#setHealth(door, rules.health);
  }

  /** Whether someone is in a building, or close to it. */
  #isNear(building: number, person: Point): boolean {
    const area = this.#map.buildings[building];
    return area !== undefined && distanceToArea(person, area) < rules.safeDistance;
  }

  /** Standing beside a door, or walking past, leaves it shut. */
  #isWalkingInto({ squad, state, walking }: Survivor, { doorway }: Door): boolean {
    if (!this.#bases.openTo(squad).has(doorway.building)) return false;
    const ahead = {
      x: state.x + walking.x * rules.opensAhead,
      y: state.y + walking.y * rules.opensAhead,
    };
    return distanceToArea(ahead, doorway) < bodyRadius;
  }

  #setHealth(door: Door, health: number): void {
    door.health = Math.max(0, Math.min(rules.health, health));
    door.state.health = percentOf(door.health);
    if (!isBroken(door)) return;
    door.ticksSafe = 0;
    this.#setOpen(door, true);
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

/** A shut door blocks the view of itself, so this looks for the ground on either side of it. */
function isInSight(map: GameMap, viewer: Viewer, area: Area): boolean {
  const isAcross = area.width > area.height;
  return [...tilesIn(area)].some(([x, y]) =>
    [-1, 1].some((side) => {
      const beside = isAcross ? { x, y: y + side } : { x: x + side, y };
      const middle = middleOfTile(beside.x, beside.y);
      return canSee(viewer, middle, map, fairness.earlySend);
    }),
  );
}
