import type { GameMap } from "@deadseed/shared";
import type { BaseState, MatchState, SquadState } from "@deadseed/shared/messages";
import { find, write } from "../page.ts";
import { baseName, sideName } from "./names.ts";

const WELCOME_MS = 6000;
const RESULT_MS = 3500;

interface WatchedBase {
  readonly state: BaseState;
  readonly name: string;
  holder: number;
}

interface Settings {
  readonly map: GameMap;
  readonly squad: number;
  readonly squads: MatchState["squads"];
  readonly bases: MatchState["bases"];
}

/** Tells you how things ended for your squad. Whatever still needs you gets an arrow instead. */
export class BaseNews {
  readonly #line = find("news", HTMLElement);
  readonly #squad: number;
  readonly #bases: readonly WatchedBase[];
  readonly #own: SquadState | undefined;
  #wavesBeaten: number;
  #msLeft = 0;

  constructor({ map, squad, squads, bases }: Settings) {
    this.#squad = squad;
    this.#own = squads[squad];
    this.#wavesBeaten = this.#own?.wavesBeaten ?? 0;
    this.#bases = [...bases].map((state) => ({
      state,
      name: baseName(map, state.building),
      holder: state.holder,
    }));
    const own = this.#bases.filter(({ holder }) => holder === squad).map(({ name }) => name);
    this.#tell(
      own.length > 0
        ? `Your base is the ${own.join(" and the ")}. Follow the arrow to capture more.`
        : "Your squad has no base. Follow the arrow to capture one.",
      WELCOME_MS,
    );
  }

  update(elapsedMs: number): void {
    this.#msLeft -= elapsedMs;
    this.#watchWaves();
    for (const base of this.#bases) this.#watchBase(base);
    this.#line.hidden = this.#msLeft <= 0;
  }

  #watchBase(base: WatchedBase): void {
    const { holder } = base.state;
    if (holder === base.holder) return;
    if (holder === this.#squad) this.#tell(`You captured the ${base.name}!`, RESULT_MS);
    if (base.holder === this.#squad) {
      this.#tell(`You lost the ${base.name} to ${sideName(holder).toLowerCase()}!`, RESULT_MS);
    }
    base.holder = holder;
  }

  #watchWaves(): void {
    const { wavesBeaten = 0 } = this.#own ?? {};
    if (wavesBeaten > this.#wavesBeaten) this.#tell("You beat the wave! Bonus points.", RESULT_MS);
    this.#wavesBeaten = wavesBeaten;
  }

  #tell(words: string, forMs: number): void {
    this.#msLeft = forMs;
    write(this.#line, words);
  }
}
