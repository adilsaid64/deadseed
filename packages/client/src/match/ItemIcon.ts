import { Item } from "@deadseed/shared";
import { itemArt } from "../art/items/itemArt.ts";

/** Drawn bigger than shown, so they are sharp on a phone. */
const WIDTH = 88;

/** A small picture of an item, for the bars on top of the game. */
export class ItemIcon {
  readonly canvas = document.createElement("canvas");
  readonly #pen: CanvasRenderingContext2D;
  readonly #scale: number;

  /** Guns are long, so they need a smaller scale to fit than ammo does. */
  constructor(scale: number) {
    this.#scale = scale;
    this.canvas.width = this.canvas.height = WIDTH;
    const pen = this.canvas.getContext("2d");
    if (!pen) throw new Error("This browser can't draw");
    this.#pen = pen;
  }

  show(item: Item): void {
    this.#pen.setTransform(1, 0, 0, 1, 0, 0);
    this.#pen.clearRect(0, 0, WIDTH, WIDTH);
    if (item === Item.Nothing) return;
    this.#pen.setTransform(this.#scale, 0, 0, this.#scale, WIDTH / 2, WIDTH / 2);
    itemArt[item].draw(this.#pen);
  }
}
