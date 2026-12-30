import { type Area, pointNoise, tuning } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { palette } from "../../palette.ts";
import { newCanvas } from "../canvas.ts";
import { css, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";

const { tileSize } = tuning.world;
const { door: colours } = palette;
/** Doors are thinner than the walls they slide into. */
const THICKNESS = 22;
/** Where the front of a door starts, level with the walls'. */
const FACE_TOP = 26;
const INSET = (tileSize - THICKNESS) / 2;
/** How much of each half still sticks out of the wall when it is open. */
const STICKS_OUT = 5;
const SLIDE_PER_MS = 1 / 160;
const SHAKE_MS = 220;
const HEALTH_BAR = { width: 60, height: 6 };

interface Settings {
  readonly artSeed: number;
  readonly depth: number;
  readonly healthDepth: number;
}

interface Condition {
  readonly isOpen: boolean;
  /** From 100 to 0, which is broken. */
  readonly health: number;
  /** Whether it opens for you. */
  readonly opensForYou: boolean;
}

/** A door in two halves, which slide apart into the walls on either side. */
export class DoorPicture {
  readonly #scene: Scene;
  readonly #area: Area;
  readonly #isAcross: boolean;
  readonly #halfLength: number;
  readonly #halves: readonly [GameObjects.Image, GameObjects.Image];
  readonly #wreck: GameObjects.Image;
  readonly #healthTrack: GameObjects.Rectangle;
  readonly #healthBar: GameObjects.Rectangle;
  /** 0 is shut, and 1 is open. */
  #openness = 0;
  #opensForYou = false;
  #lastHealth = 100;
  #shakeMsLeft = 0;

  constructor(scene: Scene, area: Area, { artSeed, depth, healthDepth }: Settings) {
    this.#scene = scene;
    this.#area = area;
    this.#isAcross = area.width > area.height;
    this.#halfLength = (Math.max(area.width, area.height) * tileSize) / 2;
    const half = (): GameObjects.Image =>
      scene.add
        .image(0, 0, halfTexture(scene, this.#halfLength, this.#isAcross, this.#opensForYou))
        .setOrigin(0)
        .setDepth(depth);
    this.#halves = [half(), half()];
    const [x, y] = [area.x * tileSize, area.y * tileSize];
    this.#wreck = scene.add
      .image(x, y, wreckTexture(scene, area, artSeed))
      .setOrigin(0)
      .setDepth(depth)
      .setVisible(false);
    const { width, height } = HEALTH_BAR;
    const left = x + (area.width * tileSize - width) / 2;
    const bar = (colour: number, edge: number): GameObjects.Rectangle =>
      scene.add
        .rectangle(left - edge, y - 14 - edge, width + edge * 2, height + edge * 2, colour)
        .setOrigin(0)
        .setDepth(healthDepth);
    this.#healthTrack = bar(palette.doorHealth.empty, 2);
    this.#healthBar = bar(palette.doorHealth.full, 0);
  }

  draw({ isOpen, health, opensForYou }: Condition, elapsedMs: number): void {
    const isBroken = health === 0;
    const change = elapsedMs * SLIDE_PER_MS * (isOpen ? 1 : -1);
    this.#openness = Math.max(0, Math.min(1, this.#openness + change));
    this.#shakeMsLeft = health < this.#lastHealth ? SHAKE_MS : this.#shakeMsLeft - elapsedMs;
    this.#lastHealth = health;

    this.#showLamp(opensForYou);
    this.#wreck.setVisible(isBroken);
    for (const half of this.#halves) half.setVisible(!isBroken);
    this.#placeHalves();
    const isDamaged = health < 100 && !isBroken;
    this.#healthTrack.setVisible(isDamaged);
    this.#healthBar.setVisible(isDamaged).setScale(health / 100, 1);
  }

  #showLamp(opensForYou: boolean): void {
    if (opensForYou === this.#opensForYou) return;
    this.#opensForYou = opensForYou;
    const texture = halfTexture(this.#scene, this.#halfLength, this.#isAcross, opensForYou);
    for (const half of this.#halves) half.setTexture(texture);
  }

  /** Whatever has slid into the wall is cut off, because walls are painted on the ground. */
  #placeHalves(): void {
    const slid = this.#openness * (this.#halfLength - STICKS_OUT);
    const left = this.#halfLength - slid;
    const shake = this.#shakeMsLeft > 0 ? Math.sin(this.#shakeMsLeft / 9) * 2.5 : 0;
    const [x, y] = [this.#area.x * tileSize, this.#area.y * tileSize];
    const [first, second] = this.#halves;
    if (this.#isAcross) {
      first.setPosition(x - slid, y + shake).setCrop(slid, 0, left, tileSize);
      second.setPosition(x + this.#halfLength + slid, y + shake).setCrop(0, 0, left, tileSize);
    } else {
      first.setPosition(x + shake, y - slid).setCrop(0, slid, tileSize, left);
      second.setPosition(x + shake, y + this.#halfLength + slid).setCrop(0, 0, tileSize, left);
    }
  }
}

/** Both halves look the same, and so do all doors of one size. */
function halfTexture(
  scene: Scene,
  length: number,
  isAcross: boolean,
  opensForYou: boolean,
): string {
  const key = `door/${length}/${isAcross ? "across" : "down"}/${opensForYou ? "open" : "locked"}`;
  if (scene.textures.exists(key)) return key;
  const [width, height] = isAcross ? [length, tileSize] : [tileSize, length];
  const texture = newCanvas(scene, key, width, height);
  const pen = texture.context;
  const lamp = opensForYou ? colours.unlocked : colours.locked;
  if (isAcross) paintAcross(pen, length, lamp);
  else paintDown(pen, length, lamp);
  texture.refresh();
  return key;
}

/** Seen from the front, so its face shows below its top, like a wall's. */
function paintAcross(pen: CanvasRenderingContext2D, length: number, lamp: Rgb): void {
  const rect = rectPainter(pen);
  rect(colours.top, 0, INSET, length, THICKNESS);
  rect(colours.edge, 0, INSET, length, 3);
  rect(colours.face, 0, FACE_TOP, length, tileSize - FACE_TOP);
  rect(colours.line, 0, FACE_TOP + 6, length, 2);
  for (const x of [0, length - 2]) rect(colours.line, x, INSET, 2, tileSize - INSET);
  rect(lamp, length / 2 - 6, 16, 12, 4);
}

function paintDown(pen: CanvasRenderingContext2D, length: number, lamp: Rgb): void {
  const rect = rectPainter(pen);
  rect(palette.furniture.darkMetal, INSET + THICKNESS, 6, 5, length - 6);
  rect(colours.top, INSET, 0, THICKNESS, length);
  rect(colours.edge, INSET, 0, 3, length);
  for (const y of [0, length - 2]) rect(colours.line, INSET, y, THICKNESS, 2);
  rect(lamp, tileSize / 2 - 2, length / 2 - 6, 4, 12);
}

function wreckTexture(scene: Scene, area: Area, artSeed: number): string {
  const key = `door/wreck/${area.x}/${area.y}`;
  const [width, height] = [area.width * tileSize, area.height * tileSize];
  const texture = newCanvas(scene, key, width, height);
  const pen = texture.context;
  const pieces = Math.max(area.width, area.height) * 7;
  for (let piece = 0; piece < pieces; piece++) {
    const random = (which: number): number =>
      pointNoise(area.x * 32 + piece, area.y * 32 + which, artSeed + Seed.DoorWreck);
    pen.setTransform(1, 0, 0, 1, 8 + random(0) * (width - 16), 8 + random(1) * (height - 16));
    pen.rotate(random(2) * Math.PI);
    const [long, thin] = [6 + random(3) * 13, 3 + random(4) * 5];
    pen.fillStyle = palette.shadow;
    pen.fillRect(-long / 2 + 2, -thin / 2 + 2, long, thin);
    pen.fillStyle = css(random(5) > 0.4 ? colours.top : colours.face);
    pen.fillRect(-long / 2, -thin / 2, long, thin);
  }
  texture.refresh();
  return key;
}

function rectPainter(pen: CanvasRenderingContext2D) {
  return (colour: Rgb, x: number, y: number, width: number, height: number): void => {
    pen.fillStyle = css(colour);
    pen.fillRect(x, y, width, height);
  };
}
