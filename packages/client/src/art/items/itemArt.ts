import { type Gun, Item, type RealItem } from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { brighten, css, type Rgb } from "../colour.ts";

const { items: colours } = palette;

interface ItemArt {
  readonly name: string;
  /** Pointing right, around its own middle. */
  readonly draw: (pen: CanvasRenderingContext2D) => void;
  /** How far in front of someone its middle is when they hold it. */
  readonly heldAt: number;
}

/** How each item looks, on the ground, in your hands and in your bag. */
export const itemArt: Readonly<Record<RealItem, ItemArt>> = {
  [Item.Pistol]: {
    name: "Pistol",
    heldAt: 16,
    draw: (pen) => {
      block(pen, colours.grip, -6, 0, 4, 6);
      block(pen, colours.metal, -7, -3, 14, 4);
    },
  },
  [Item.Shotgun]: {
    name: "Shotgun",
    heldAt: 17,
    draw: (pen) => {
      block(pen, colours.wood, -14, -2, 9, 6);
      block(pen, colours.metal, -5, -3, 19, 5);
      block(pen, colours.wood, 2, 0, 7, 4);
    },
  },
  [Item.Rifle]: {
    name: "Rifle",
    heldAt: 19,
    draw: (pen) => {
      block(pen, colours.army, -16, -2, 8, 5);
      block(pen, colours.metal, 4, -2, 13, 2.5);
      block(pen, colours.army, -8, -3, 13, 5);
      block(pen, colours.metal, -3, 1, 4, 7);
      block(pen, colours.metal, -5, -6, 7, 2.5);
    },
  },
  [Item.Medkit]: {
    name: "Medkit",
    heldAt: 17,
    draw: (pen) => {
      block(pen, colours.medkit, -8, -6, 16, 13);
      pen.fillStyle = css(colours.cross);
      pen.fillRect(-1.5, -3.5, 3, 8);
      pen.fillRect(-4, -1, 8, 3);
    },
  },
  [Item.Ammo]: {
    name: "Ammo",
    heldAt: 17,
    draw: (pen) => {
      for (const x of [-4.5, 0, 4.5]) {
        fillOval(pen, css(colours.brass), x, -5, 1.8, 4);
      }
      block(pen, colours.army, -8, -4, 16, 11);
      pen.fillStyle = css(colours.brass);
      pen.fillRect(-8, 0, 16, 2);
    },
  },
};

/** How far the end of each gun is from the middle of whoever holds it. */
export const muzzleAt: Readonly<Record<Gun, number>> = {
  [Item.Pistol]: 23,
  [Item.Shotgun]: 31,
  [Item.Rifle]: 36,
};

/** A box, lit from the top like everything else. The dark edge keeps it clear of the ground. */
function block(
  pen: CanvasRenderingContext2D,
  colour: Rgb,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  pen.fillStyle = css(colours.edge);
  pen.fillRect(x - 1, y - 1, width + 2, height + 2);
  pen.fillStyle = css(colour);
  pen.fillRect(x, y, width, height);
  pen.fillStyle = css(brighten(colour, 1.35));
  pen.fillRect(x, y, width, Math.min(1.5, height / 2));
}
