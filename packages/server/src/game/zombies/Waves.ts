import { NOBODY, pickFrom, type Random, TICKS_PER_SECOND, ZombieKind } from "@deadseed/shared";
import type { WaveState } from "@deadseed/shared/messages";
import type { Bases } from "../Bases.ts";
import type { Survivor } from "../Survivor.ts";
import { waves } from "../tuning.ts";
import type { Horde } from "./Horde.ts";

interface Settings {
  /** The squad that holds the base is told this. */
  readonly state: WaveState;
  readonly bases: Pick<Bases, "of" | "holderOf" | "middleOf">;
  readonly horde: Pick<Horde, "isRaiding" | "raid">;
  /** Must be secret, or someone could work out where they will go. */
  readonly random: Random;
  /** Told which squad still has its base once a whole wave is dead. */
  readonly onBeaten: (squad: number) => void;
}

/** Sends zombies to take bases, from whoever is in front. Each wave is bigger than the last. */
export class Waves {
  readonly #settings: Settings;
  #ticksLeft: number = waves.firstAfter;
  #sent = 0;
  #isUnderWay = false;

  constructor(settings: Settings) {
    this.#settings = settings;
    settings.state.building = NOBODY;
  }

  /** Takes the squads that are in front, out of those with a base. */
  step(leaders: readonly number[], people: readonly Survivor[]): void {
    const { state, bases, horde } = this.#settings;
    if (state.building !== NOBODY) this.#checkOn(state.building);

    if (this.#ticksLeft > waves.warning) {
      this.#ticksLeft--;
      return;
    }
    // One that is still going on gets more zombies, instead of a second one starting.
    const target = state.building === NOBODY ? this.#pickBase(leaders) : state.building;
    // With every base lost, they wait until there is one to take.
    if (target === undefined) return;
    this.#ticksLeft--;
    this.#announce(target, Math.ceil(this.#ticksLeft / TICKS_PER_SECOND));
    if (this.#ticksLeft > 0) return;
    horde.raid(target, bases.middleOf(target), this.#kindsFor(target, people), people);
    this.#sent++;
    this.#isUnderWay = true;
    this.#ticksLeft = waves.ticksBetween;
  }

  /** One can be over before or after the warning for the next one, which is for the same base. */
  #checkOn(building: number): void {
    const { state, bases, horde, onBeaten } = this.#settings;
    const holder = bases.holderOf(building);
    const hasEnded = this.#isUnderWay && !horde.isRaiding;
    if (hasEnded) this.#isUnderWay = false;
    if (hasEnded && holder !== NOBODY) onBeaten(holder);
    const isNextComing = state.secondsLeft > 0 && holder !== NOBODY;
    if (!this.#isUnderWay && !isNextComing) this.#announce(NOBODY, 0);
  }

  #announce(building: number, secondsLeft: number): void {
    this.#settings.state.assign({ building, secondsLeft });
  }

  #pickBase(leaders: readonly number[]): number | undefined {
    const { bases, random } = this.#settings;
    if (leaders.length === 0) return undefined;
    return pickFrom([...bases.of(pickFrom(leaders, random()))], random());
  }

  #kindsFor(building: number, people: readonly Survivor[]): ZombieKind[] {
    const { bases } = this.#settings;
    const holder = bases.holderOf(building);
    const extraBases = bases.of(holder).size - 1;
    const extraPeople = Math.max(0, people.filter(({ squad }) => squad === holder).length - 1);
    const { startWith, perWave, perExtraBase, perExtraPerson, most } = waves.size;
    const wanted =
      startWith + perWave * this.#sent + perExtraBase * extraBases + perExtraPerson * extraPeople;
    return Array.from({ length: Math.min(most, wanted) }, (_, index) => kindOf(index + 1));
  }
}

function kindOf(number: number): ZombieKind {
  if (number % waves.bruteEvery === 0) return ZombieKind.Brute;
  return number % waves.runnerEvery === 0 ? ZombieKind.Runner : ZombieKind.Walker;
}
