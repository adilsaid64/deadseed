import { type Condition, canSee, type GameMap, type Viewer } from "@deadseed/shared";
import type { Character } from "../art/characters/Character.ts";
import { postureAt } from "../art/characters/posture.ts";
import type { Prediction } from "./prediction.ts";

const FADE_PER_MS = 1 / 90;

/** What people and zombies have in common. */
interface Being extends Viewer {
  readonly condition: Condition;
}

/** Someone in view, where they are being drawn. */
export interface Seen<T> extends Viewer {
  readonly being: T;
}

interface Settings<T extends Being> {
  /** Everyone the server has told us about. */
  readonly beings: ReadonlyMap<string, T>;
  readonly map: GameMap;
  readonly prediction: Prediction;
  readonly newCharacter: (id: string, being: T) => Character;
  /** A number that goes up each time something happens to one of them. */
  readonly count: (being: T) => number;
  /** Called when that number changes on someone in view. */
  readonly onCount: (character: Character, seen: Seen<T>) => void;
}

interface Member {
  readonly character: Character;
  count: number;
}

/** Draws a group the server decides the movements of: the other players, or the zombies. */
export class Crowd<T extends Being> {
  readonly #settings: Settings<T>;
  readonly #members = new Map<string, Member>();

  constructor(settings: Settings<T>) {
    this.#settings = settings;
  }

  /**
   * Returns those in view. The server sends them slightly before they come into view, and they
   * aren't shown until they do.
   */
  draw(self: Viewer & { readonly id: string }, elapsedMs: number): Seen<T>[] {
    const { beings, map, prediction, count, onCount } = this.#settings;
    this.#removeMissing();
    const inView: Seen<T>[] = [];
    for (const [id, being] of beings) {
      if (id === self.id) continue;
      const member = this.#members.get(id) ?? this.#add(id, being);
      const { character } = member;
      const place = prediction.other(being);
      const seen = { ...place, being };
      const posture = postureAt(map, place, being.condition);
      character.place({ ...place, posture }, elapsedMs);
      const isInView = canSee(self, place, map);
      if (isInView) inView.push(seen);
      const fade = elapsedMs * FADE_PER_MS * (isInView ? 1 : -1);
      character.opacity = Math.max(0, Math.min(1, character.opacity + fade));

      if (count(being) === member.count) continue;
      member.count = count(being);
      if (isInView) onCount(character, seen);
    }
    return inView;
  }

  #add(id: string, being: T): Member {
    const character = this.#settings.newCharacter(id, being);
    character.opacity = 0;
    const member = { character, count: this.#settings.count(being) };
    this.#members.set(id, member);
    return member;
  }

  #removeMissing(): void {
    for (const [id, { character }] of this.#members) {
      if (this.#settings.beings.has(id)) continue;
      character.destroy();
      this.#members.delete(id);
    }
  }
}
