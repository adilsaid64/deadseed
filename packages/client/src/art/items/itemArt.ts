import { type BagItem, type Gun, Item, type RealItem } from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { brighten, css, type Rgb } from "../colour.ts";

const { items: colours } = palette;

interface ItemArt {
  readonly name: string;
  /** Pointing right, around its own middle. */
  readonly draw: (pen: CanvasRenderingContext2D) => void;
}

/** How each item looks, on the ground and wherever someone keeps it. */
export const itemArt: Readonly<Record<RealItem, ItemArt>> = {
  [Item.Pistol]: {
    name: "Pistol",
    draw: (pen) => {
      block(pen, colours.grip, -6, 0, 4, 6);
      block(pen, colours.metal, -7, -3, 14, 4);
    },
  },
  [Item.Shotgun]: {
    name: "Shotgun",
    draw: (pen) => {
      block(pen, colours.wood, -14, -2, 9, 6);
      block(pen, colours.metal, -5, -3, 19, 5);
      block(pen, colours.wood, 2, 0, 7, 4);
    },
  },
  [Item.Rifle]: {
    name: "Rifle",
    draw: (pen) => {
      block(pen, colours.army, -16, -2, 8, 5);
      block(pen, colours.metal, 4, -2, 13, 2.5);
      block(pen, colours.army, -8, -3, 13, 5);
      block(pen, colours.metal, -3, 1, 4, 7);
      block(pen, colours.metal, -5, -6, 7, 2.5);
    },
  },
  [Item.SubmachineGun]: {
    name: "Submachine gun",
    draw: (pen) => {
      block(pen, colours.grip, -13, -2, 5, 3);
      block(pen, colours.grip, -4, 1, 3.5, 6);
      block(pen, colours.metal, 2, 1, 3.5, 9);
      block(pen, colours.metal, -8, -4, 16, 5.5);
      block(pen, colours.metal, 8, -2.5, 5, 2);
    },
  },
  [Item.Medkit]: {
    name: "Medkit",
    draw: (pen) => {
      block(pen, colours.medkit, -8, -6, 16, 13);
      pen.fillStyle = css(colours.cross);
      pen.fillRect(-1.5, -3.5, 3, 8);
      pen.fillRect(-4, -1, 8, 3);
    },
  },
  [Item.LightRounds]: {
    name: "Light rounds",
    draw: (pen) => {
      for (const x of [-6, -2, 2, 6]) bullet(pen, x, -3, 1.6, 4);
      ammoBox(pen, colours.lightBox, 8, 2);
    },
  },
  [Item.HeavyRounds]: {
    name: "Heavy rounds",
    draw: (pen) => {
      for (const x of [-5, 0, 5]) bullet(pen, x, -4, 2, 8);
      ammoBox(pen, colours.army, 8, 1);
    },
  },
  [Item.Shells]: {
    name: "Shells",
    draw: (pen) => {
      for (const x of [-6.5, 0, 6.5]) {
        block(pen, colours.shell, x - 2, -8, 4, 11);
        block(pen, colours.brass, x - 2, 3, 4, 4);
      }
    },
  },
};

/** How far in front of someone the middle of each is when they hold it. */
export const heldAt: Readonly<Record<BagItem, number>> = {
  [Item.Pistol]: 16,
  [Item.Shotgun]: 17,
  [Item.Rifle]: 19,
  [Item.SubmachineGun]: 17,
  [Item.Medkit]: 17,
};

/** How far the end of each gun is from the middle of whoever holds it. */
export const muzzleAt: Readonly<Record<Gun, number>> = {
  [Item.Pistol]: 23,
  [Item.Shotgun]: 31,
  [Item.Rifle]: 36,
  [Item.SubmachineGun]: 30,
};

/** Standing on end, with its tip at the top. */
function bullet(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfWidth: number,
  halfHeight: number,
): void {
  fillOval(pen, css(colours.edge), x, y, halfWidth + 1, halfHeight + 1);
  fillOval(pen, css(colours.brass), x, y, halfWidth, halfHeight);
}

/** Open at the top, with a brass stripe. */
function ammoBox(pen: CanvasRenderingContext2D, colour: Rgb, halfWidth: number, y: number): void {
  block(pen, colour, -halfWidth, y - 2, halfWidth * 2, 9);
  pen.fillStyle = css(colours.brass);
  pen.fillRect(-halfWidth, y + 2, halfWidth * 2, 1.5);
}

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
