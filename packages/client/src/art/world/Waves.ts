import {
  createRandom,
  type GameMap,
  middleOfTile,
  type Point,
  pickFrom,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { prefersStillness } from "../../page.ts";
import { coloursOf, hex } from "../colour.ts";
import { newPicture } from "../pictures.ts";
import { Seed } from "../seeds.ts";
import { forEachTile } from "./forEachTile.ts";

const { tileSize } = tuning.world;

/** What share of the open water has a wave on it. */
const HOW_MANY = 0.4;
const LASTS_MS = 3600;
const DRIFT = 12;
const BRIGHTEST = 0.65;
/** For players who asked their device for less movement. */
const STILL = 0.5;

interface Wave {
  readonly image: GameObjects.Image;
  readonly x: number;
  /** Where in its life it starts, so that they don't all rise together. */
  readonly start: number;
}

/** Glints that drift over the water, so that it never looks like dark ground. */
export class Waves {
  readonly #waves: readonly Wave[];
  readonly #isStill = prefersStillness();
  #age = 0;

  constructor(scene: Scene, map: GameMap, depth: number) {
    const random = createRandom(map.artSeed + Seed.Waves);
    const { glints } = coloursOf(map);
    const stray = (): number => (random() - 0.5) * tileSize;
    this.#waves = openWater(map)
      .filter(() => random() < HOW_MANY)
      .map((middle) => {
        const x = middle.x + stray();
        const image = newPicture(scene, "world/wave", drawWave).setPosition(x, middle.y + stray());
        image.setTint(hex(pickFrom(glints, random())));
        image.setDepth(depth).setScale(image.scale * (0.7 + random() * 0.6));
        return { image, x, start: random() };
      });
    this.draw(0);
  }

  draw(elapsedMs: number): void {
    this.#age += elapsedMs / LASTS_MS;
    for (const { image, x, start } of this.#waves) {
      const age = this.#isStill ? STILL : (this.#age + start) % 1;
      image.setX(x + (age - 0.5) * DRIFT).setAlpha(Math.sin(age * Math.PI) * BRIGHTEST);
    }
  }
}

/** The middle of each tile with water all round it, so that no wave is washed up on the shore. */
function openWater(map: GameMap): Point[] {
  const around = [-1, 0, 1];
  const middles: Point[] = [];
  forEachTile(map, ({ x, y }) => {
    const isOpen = around.every((down) =>
      around.every((across) => tileAt(map, x + across, y + down) === Tile.Water),
    );
    if (isOpen) middles.push(middleOfTile(x, y));
  });
  return middles;
}

/** Flat and chunky, like the ground. White, to be tinted. */
function drawWave(pen: CanvasRenderingContext2D): void {
  pen.fillStyle = "white";
  pen.fillRect(-13, -4, 20, 2.5);
  pen.fillRect(-4, 2, 15, 2.5);
}
