import { canSee, type GameMap, stanceAt, type Viewer } from "@deadseed/shared";
import type { PlayerState } from "@deadseed/shared/messages";
import type { Marker } from "../art/Minimap.ts";
import type { Person } from "../art/people/Person.ts";
import type { MatchConnection } from "../online/connect.ts";
import type { Prediction } from "./prediction.ts";

const FADE_PER_MS = 1 / 90;

interface Settings {
  readonly room: MatchConnection;
  readonly map: GameMap;
  readonly prediction: Prediction;
  readonly newPerson: (sessionId: string, player: PlayerState) => Person;
}

/** Draws everyone else the server has told us about. */
export class OtherPeople {
  readonly #settings: Settings;
  readonly #people = new Map<string, Person>();

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  /**
   * Returns the people in view. The server sends people slightly before they come into view, and
   * they aren't shown until they do.
   */
  draw(self: Viewer, elapsedMs: number): Marker[] {
    const { room, map, prediction } = this.#settings;
    this.#removeMissing();
    const visible: Marker[] = [];
    for (const [sessionId, player] of room.state.players) {
      if (sessionId === room.sessionId) continue;
      const person = this.#people.get(sessionId) ?? this.#add(sessionId, player);
      const { x, y, aim } = prediction.other(player);
      person.place({ x, y, aim, stance: stanceAt(map, { x, y }) }, elapsedMs);
      const isVisible = canSee(self, { x, y }, map);
      if (isVisible) visible.push({ x, y, coat: player.coat });
      const fade = elapsedMs * FADE_PER_MS * (isVisible ? 1 : -1);
      person.opacity = Math.max(0, Math.min(1, person.opacity + fade));
    }
    return visible;
  }

  #add(sessionId: string, player: PlayerState): Person {
    const person = this.#settings.newPerson(sessionId, player);
    person.opacity = 0;
    this.#people.set(sessionId, person);
    return person;
  }

  #removeMissing(): void {
    for (const [sessionId, person] of this.#people) {
      if (this.#settings.room.state.players.has(sessionId)) continue;
      person.destroy();
      this.#people.delete(sessionId);
    }
  }
}
