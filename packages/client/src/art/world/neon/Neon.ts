import { createRandom, type GameMap, pointNoise, smoothNoise } from "@deadseed/shared";
import { BlendModes, type GameObjects, type Scene } from "phaser";
import { prefersStillness } from "../../../page.ts";
import { Seed } from "../../seeds.ts";
import { hangSigns } from "./neonSigns.ts";
import { drawTubes } from "./tubes.ts";

const TUBES_OPACITY = 0.85;

/** The share of signs with a loose connection. */
const FAULTY = 0.35;
const FLICKER_MS = 70;
const DIMMED = 0.45;
/** Faulty signs have good and bad spells, about this long. */
const SPELL_MS = 1600;

/**
 * The lights of a city: tubes round its buildings and canal, and signs on the walls. They show in
 * the dark, but only light themselves. What a player can see still depends on their torch alone.
 */
export class Neon {
  readonly #faulty: readonly GameObjects.Image[];
  readonly #isStill = prefersStillness();
  #elapsedMs = 0;

  constructor(scene: Scene, map: GameMap, depth: number) {
    drawTubes(scene, map).setDepth(depth).setBlendMode(BlendModes.ADD).setAlpha(TUBES_OPACITY);
    const signs = hangSigns(scene, map).map((sign) => sign.setDepth(depth));
    const random = createRandom(map.artSeed + Seed.NeonSign);
    this.#faulty = signs.filter(() => random() < FAULTY);
  }

  draw(elapsedMs: number): void {
    if (this.#isStill) return;
    this.#elapsedMs += elapsedMs;
    this.#faulty.forEach((sign, index) => {
      const isBadSpell = smoothNoise(this.#elapsedMs / SPELL_MS, index * 9, Seed.Flicker) > 0.6;
      const moment = Math.floor(this.#elapsedMs / FLICKER_MS);
      const isDim = isBadSpell && pointNoise(moment, index, Seed.Flicker) < 0.5;
      sign.setAlpha(isDim ? DIMMED : 1);
    });
  }
}
