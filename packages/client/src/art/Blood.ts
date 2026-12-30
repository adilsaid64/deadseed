import {
  createRandom,
  type GameMap,
  type Point,
  Tile,
  tileAtPoint,
  type Viewer,
} from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { palette } from "../palette.ts";
import { fillBlob, newCanvas } from "./canvas.ts";
import { brighten, css, hex } from "./colour.ts";

const STAIN_SHAPES = 6;
const STAIN_WIDTH = 64;
/** After this many, the oldest is moved to where the newest should go. */
const MOST_STAINS = 160;
const DROP_LASTS_MS = 380;
/** How much of its speed a drop keeps after each millisecond. */
const DRAG_PER_MS = 0.994;

/** How much comes out. Speeds are in world pixels per millisecond. */
const SPRAY = {
  hurt: { drops: 11, slowest: 0.06, fastest: 0.28 },
  killed: { drops: 22, slowest: 0.06, fastest: 0.36 },
};
/** The furthest a drop can stray from straight behind them, in radians. */
const SPRAY_SPREAD = 1.7;
/** How big each stain is, and how far from them the ones they spray land. */
const SPRAYED_STAIN = { smallest: 0.4, biggest: 0.65, nearest: 14, furthest: 28 };
const POOL_STAIN = { smallest: 0.9, biggest: 1.2 };

/** Whose blood it is. */
export type BloodOwner = keyof typeof palette.blood;

interface Wound extends Viewer {
  readonly owner: BloodOwner;
  readonly isFatal: boolean;
}

interface Drop {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  age: number;
  readonly size: number;
  readonly colour: number;
}

interface Depths {
  readonly stains: number;
  readonly drops: number;
}

/** Sprays from anyone who is hurt, and the stains that are left on the ground. */
export class Blood {
  readonly #scene: Scene;
  readonly #map: GameMap;
  readonly #stainDepth: number;
  readonly #pen: GameObjects.Graphics;
  readonly #stains: GameObjects.Image[] = [];
  #stainsSoFar = 0;
  #drops: Drop[] = [];

  constructor(scene: Scene, map: GameMap, depths: Depths) {
    this.#scene = scene;
    this.#map = map;
    this.#stainDepth = depths.stains;
    this.#pen = scene.add.graphics().setDepth(depths.drops);
    for (const owner of Object.keys(palette.blood) as BloodOwner[]) paintStains(scene, owner);
  }

  get dropsInAir(): number {
    return this.#drops.length;
  }

  /** Most of it goes out behind them, because they are usually facing whatever hurt them. */
  spill({ x, y, aim, owner, isFatal }: Wound): void {
    const colour = hex(palette.blood[owner]);
    const { drops, slowest, fastest } = isFatal ? SPRAY.killed : SPRAY.hurt;
    for (let count = 0; count < drops; count++) {
      // Two random numbers, so that most go nearly straight.
      const angle = aim + Math.PI + (Math.random() + Math.random() - 1) * SPRAY_SPREAD;
      const speed = between(slowest, fastest);
      this.#drops.push({
        x: x + Math.cos(angle) * 6,
        y: y + Math.sin(angle) * 6,
        speedX: Math.cos(angle) * speed,
        speedY: Math.sin(angle) * speed,
        age: Math.random() * 120,
        size: between(1.4, 3.4),
        colour,
      });
    }
    const { smallest, biggest, nearest, furthest } = SPRAYED_STAIN;
    const reach = between(nearest, furthest);
    const landsAt = { x: x - Math.cos(aim) * reach, y: y - Math.sin(aim) * reach };
    this.#stain(landsAt, owner, between(smallest, biggest));
    if (isFatal) this.#stain({ x, y }, owner, between(POOL_STAIN.smallest, POOL_STAIN.biggest));
  }

  draw(elapsedMs: number): void {
    this.#pen.clear();
    this.#drops = this.#drops.filter(({ age }) => age < DROP_LASTS_MS);
    const drag = DRAG_PER_MS ** elapsedMs;
    for (const drop of this.#drops) {
      this.#pen.fillStyle(drop.colour, 1 - (drop.age / DROP_LASTS_MS) ** 2);
      this.#pen.fillCircle(drop.x, drop.y, drop.size);
      drop.x += drop.speedX * elapsedMs;
      drop.y += drop.speedY * elapsedMs;
      drop.speedX *= drag;
      drop.speedY *= drag;
      drop.age += elapsedMs;
    }
  }

  #stain({ x, y }: Point, owner: BloodOwner, scale: number): void {
    // Water washes it away.
    if (tileAtPoint(this.#map, x, y) === Tile.Water) return;
    const place = this.#stainsSoFar++ % MOST_STAINS;
    const stain = this.#stains[place] ?? this.#scene.add.image(0, 0, "").setDepth(this.#stainDepth);
    this.#stains[place] = stain;
    stain
      .setTexture(stainKey(owner, Math.floor(Math.random() * STAIN_SHAPES)))
      .setPosition(x, y)
      .setRotation(Math.random() * Math.PI * 2)
      .setScale(scale)
      .setAlpha(0.75);
  }
}

function stainKey(owner: BloodOwner, shape: number): string {
  return `blood/${owner}/${shape}`;
}

/** One big splash, with smaller drops thrown out around it. */
function paintStains(scene: Scene, owner: BloodOwner): void {
  const middle = STAIN_WIDTH / 2;
  for (let shape = 0; shape < STAIN_SHAPES; shape++) {
    const texture = newCanvas(scene, stainKey(owner, shape), STAIN_WIDTH, STAIN_WIDTH);
    const pen = texture.context;
    const random = createRandom(shape + 1);
    const colour = css(brighten(palette.blood[owner], 0.6));
    for (let blob = 0; blob < 4; blob++) {
      const [x, y] = [middle + (random() - 0.5) * 16, middle + (random() - 0.5) * 16];
      fillBlob(pen, random, colour, x, y, 5 + random() * 6);
    }
    for (let drop = 0; drop < 9; drop++) {
      const angle = random() * Math.PI * 2;
      const reach = 14 + random() * 14;
      const [x, y] = [middle + Math.cos(angle) * reach, middle + Math.sin(angle) * reach];
      fillBlob(pen, random, colour, x, y, 0.8 + random() * 2.2);
    }
    texture.refresh();
  }
}

function between(least: number, most: number): number {
  return least + Math.random() * (most - least);
}
