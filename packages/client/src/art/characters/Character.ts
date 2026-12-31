import { type Holdable, Item, type Viewer } from "@deadseed/shared";
import { GameObjects, type Scene, TintModes } from "phaser";
import { faded } from "../fade.ts";
import { forgetPictures } from "../pictures.ts";
import { Fallen } from "./Fallen.ts";
import type { Figure } from "./Figure.ts";
import { type Label, NameTag } from "./NameTag.ts";
import type { Outfit } from "./Outfit.ts";
import type { Posture } from "./posture.ts";
import { Swimmer } from "./Swimmer.ts";
import { Walker } from "./Walker.ts";

interface Pose extends Viewer {
  readonly posture: Posture;
  /** Zombies never hold anything. */
  readonly holding?: Holdable | undefined;
  /** Shown above them. Zombies have none, and you don't need telling who you are. */
  readonly label?: Label | undefined;
}

/** The most one frame adds to a stride or stroke, so appearing somewhere new isn't a giant step. */
const LONGEST_STEP = 12;
const FLASH_MS = 90;

/** A person or a zombie, seen from above. */
export class Character {
  readonly #container: GameObjects.Container;
  readonly #figures: Readonly<Record<Posture, Figure>>;
  readonly #depth: number;
  readonly #nameTag: NameTag;
  #flashMsLeft = 0;

  constructor(scene: Scene, outfit: Outfit, depth: number) {
    this.#depth = depth;
    this.#figures = {
      walking: new Walker(scene, outfit),
      swimming: new Swimmer(scene, outfit),
      fallen: new Fallen(scene, outfit),
    };
    const parts = Object.values(this.#figures).flatMap(({ below, turning }) => [below, turning]);
    for (const part of parts) part.setScale(outfit.size);
    this.#nameTag = new NameTag(scene);
    this.#container = scene.add.container(0, 0, [...parts, this.#nameTag.text]).setDepth(depth);
    if (outfit.isShared) return;
    // This also happens when the match closes.
    this.#container.once("destroy", () => forgetPictures(scene, outfit.key));
  }

  place(pose: Pose, elapsedMs: number): void {
    const { x, y, aim, posture, holding = Item.Nothing, label } = pose;
    const moved = Math.hypot(x - this.#container.x, y - this.#container.y);
    this.#container.setPosition(x, y);
    // The living walk over the dead.
    this.#container.setDepth(posture === "fallen" ? this.#depth - 1 : this.#depth);
    for (const { below, turning } of Object.values(this.#figures)) {
      below.setVisible(false);
      turning.setVisible(false);
    }
    const figure = this.#figures[posture];
    figure.below.setVisible(true);
    figure.turning.setVisible(true).setRotation(aim);
    figure.hold?.(holding);
    figure.move?.(Math.min(moved, LONGEST_STEP), elapsedMs);
    this.#nameTag.show(label);
    this.#fadeFlash(elapsedMs);
  }

  /** Turns white for a moment, to show a hit. */
  flash(): void {
    this.#flashMsLeft = FLASH_MS;
    this.#tint(TintModes.FILL);
  }

  /** For someone who hasn't come into view yet. */
  hide(): void {
    this.#container.setAlpha(0);
  }

  /** Call every frame, to fade in while they are in view and out while they aren't. */
  fade(isInView: boolean, elapsedMs: number): void {
    this.#container.setAlpha(faded(this.#container.alpha, isInView, elapsedMs));
  }

  destroy(): void {
    this.#container.destroy();
  }

  #fadeFlash(elapsedMs: number): void {
    if (this.#flashMsLeft <= 0) return;
    this.#flashMsLeft -= elapsedMs;
    if (this.#flashMsLeft <= 0) this.#tint(TintModes.MULTIPLY);
  }

  /** White either covers a picture or, when multiplied, leaves it as it was drawn. */
  #tint(mode: TintModes): void {
    for (const { turning } of Object.values(this.#figures)) {
      for (const part of turning.list) {
        if (part instanceof GameObjects.Image) part.setTint(0xffffff).setTintMode(mode);
      }
    }
  }
}
