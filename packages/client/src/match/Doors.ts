import {
  buildingsOpenTo,
  type Doorway,
  doorId,
  type GameMap,
  NOBODY,
  setDoor,
} from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";
import type { Scene } from "phaser";
import { DoorPicture } from "../art/world/DoorPicture.ts";
import { Depth } from "../scene/Depth.ts";

interface Settings {
  readonly map: GameMap;
  /** Yours. */
  readonly squad: number;
  readonly bases: MatchState["bases"];
  readonly doors: MatchState["doors"];
}

/** Draws every door, and opens and shuts them in this browser's copy of the map. */
export class Doors {
  readonly #map: GameMap;
  readonly #states: MatchState["doors"];
  readonly #bases: MatchState["bases"];
  readonly #squad: number;
  readonly #doors: readonly Door[];

  constructor(scene: Scene, { map, squad, bases, doors }: Settings) {
    this.#map = map;
    this.#squad = squad;
    this.#bases = bases;
    this.#states = doors;
    this.#doors = map.doors.map((doorway, index) => {
      const layers = { depth: Depth.Doors, healthDepth: Depth.DoorHealth };
      const picture = new DoorPicture(scene, doorway, { artSeed: map.artSeed, ...layers });
      return { id: doorId(index), doorway, picture, isBroken: false, holder: NOBODY };
    });
  }

  draw(elapsedMs: number): void {
    const open = buildingsOpenTo(this.#squad, this.#bases);
    const holders = new Map(this.#bases.map(({ building, holder }) => [building, holder]));
    for (const door of this.#doors) {
      const holder = holders.get(door.doorway.building) ?? NOBODY;
      // A base gets new doors whenever it changes hands.
      if (holder !== door.holder) door.isBroken = false;
      door.holder = holder;
      const known = this.#states.get(door.id);
      if (known) door.isBroken = known.health === 0;
      // The server only says how a door is while you can see it, or if it is yours.
      const { isOpen, health } = known ?? {
        isOpen: door.isBroken,
        health: door.isBroken ? 0 : 100,
      };
      setDoor(this.#map, door.doorway, isOpen);
      door.picture.draw(
        { isOpen, health, opensForYou: open.has(door.doorway.building) },
        elapsedMs,
      );
    }
  }
}

interface Door {
  readonly id: string;
  readonly doorway: Doorway;
  readonly picture: DoorPicture;
  /** Remembered while you can't see it. */
  isBroken: boolean;
  /** Whose it was at the time. */
  holder: number;
}
