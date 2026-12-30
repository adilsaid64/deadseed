import { canSee, type GameMap, hashText, type Viewer } from "@deadseed/shared";
import type { GroundItemState, MatchState } from "@deadseed/shared/messages";
import type { GameObjects, Scene } from "phaser";
import { fillOval } from "../art/canvas.ts";
import { faded } from "../art/fade.ts";
import { itemArt } from "../art/items/itemArt.ts";
import { newPicture } from "../art/pictures.ts";
import { palette } from "../palette.ts";
import { Depth } from "../scene/Depth.ts";

/** Everything lying on the ground that the server has told us about. */
export class GroundItems {
  readonly #scene: Scene;
  readonly #map: GameMap;
  readonly #items: MatchState["groundItems"];
  readonly #images = new Map<string, GameObjects.Image>();

  constructor(scene: Scene, map: GameMap, items: MatchState["groundItems"]) {
    this.#scene = scene;
    this.#map = map;
    this.#items = items;
  }

  /** Returns those in view. */
  draw(self: Viewer, elapsedMs: number): GroundItemState[] {
    for (const [id, image] of this.#images) {
      if (this.#items.has(id)) continue;
      image.destroy();
      this.#images.delete(id);
    }
    const inView: GroundItemState[] = [];
    for (const [id, item] of this.#items) {
      const image = this.#images.get(id) ?? this.#add(id, item);
      const isInView = canSee(self, item, this.#map);
      image.setAlpha(faded(image.alpha, isInView, elapsedMs));
      if (isInView) inView.push(item);
    }
    return inView;
  }

  #add(id: string, { item, x, y }: GroundItemState): GameObjects.Image {
    const image = newPicture(this.#scene, `everyone/ground-${item}`, (pen) => {
      fillOval(pen, palette.shadow, 2, 4, 17, 9);
      itemArt[item].draw(pen);
    });
    // Each lies its own way, the same on every screen.
    const turn = (hashText(id) % 100) / 100 - 0.5;
    image.setPosition(x, y).setRotation(turn).setAlpha(0).setDepth(Depth.Items);
    this.#images.set(id, image);
    return image;
  }
}
