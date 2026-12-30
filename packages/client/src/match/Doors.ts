import { type Doorway, doorId, type GameMap, setDoor } from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";
import type { Scene } from "phaser";
import { DoorPicture } from "../art/world/DoorPicture.ts";
import type { Home } from "../online/self.ts";
import { Depth } from "../scene/Depth.ts";

/** Draws every door, and opens and shuts them in this browser's copy of the map. */
export class Doors {
  readonly #map: GameMap;
  readonly #states: MatchState["doors"];
  readonly #doors: readonly Door[];

  constructor(scene: Scene, map: GameMap, states: MatchState["doors"], home: Home) {
    this.#map = map;
    this.#states = states;
    this.#doors = map.doors.map((doorway, index) => {
      const isYours = doorway.building === home.index;
      const layers = { depth: Depth.Doors, healthDepth: Depth.DoorHealth };
      const picture = new DoorPicture(scene, doorway, { isYours, artSeed: map.artSeed, ...layers });
      return { id: doorId(index), doorway, picture, isBroken: false };
    });
  }

  draw(elapsedMs: number): void {
    for (const door of this.#doors) {
      const known = this.#states.get(door.id);
      if (known) door.isBroken = known.health === 0;
      // The server only says how a door is while you can see it. Once broken, it stays broken.
      const { isOpen, health } = known ?? {
        isOpen: door.isBroken,
        health: door.isBroken ? 0 : 100,
      };
      setDoor(this.#map, door.doorway, isOpen);
      door.picture.draw({ isOpen, health }, elapsedMs);
    }
  }
}

interface Door {
  readonly id: string;
  readonly doorway: Doorway;
  readonly picture: DoorPicture;
  isBroken: boolean;
}
