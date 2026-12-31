import {
  createRandom,
  type Furniture,
  FurnitureKind,
  type GameMap,
  isSideways,
  pickFrom,
  type Random,
  tuning,
} from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillBlob, fillOval } from "../canvas.ts";
import { brighten, css, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";

const { tileSize } = tuning.world;
const { furniture: colours, street } = palette;
/** Bare floor left showing round the edge of each piece. */
const MARGIN = 3;

/** Something to draw, facing down, with its top left corner at 0, 0. */
interface Piece {
  readonly pen: CanvasRenderingContext2D;
  readonly random: Random;
  readonly width: number;
  readonly height: number;
}

/** Every kind must be here, or it is a type error. */
const PAINT: Readonly<Record<FurnitureKind, (piece: Piece) => void>> = {
  [FurnitureKind.Bed]: ({ pen, random, width, height }) => {
    box(pen, colours.metal, 0, 0, width, height);
    box(pen, colours.linen, 3, 3, width - 6, height - 6);
    box(pen, brighten(colours.linen, 1.12), 6, 5, width - 12, 13);
    box(pen, pickFrom<Rgb>(colours.cloth, random()), 3, 26, width - 6, height - 29);
  },
  [FurnitureKind.Sofa]: ({ pen, random, width, height }) => {
    const cloth = pickFrom<Rgb>(colours.cloth, random());
    box(pen, brighten(cloth, 0.8), 0, 0, width, height);
    const seat = (width - 14) / 2;
    for (const x of [6, 8 + seat]) box(pen, cloth, x, 11, seat, height - 13);
  },
  [FurnitureKind.Table]: ({ pen, random, width, height }) => {
    box(pen, colours.wood, 0, 3, width, height - 6);
    for (let plate = 0; plate < 2; plate++) {
      if (random() < 0.4) continue;
      const x = width * (0.28 + plate * 0.44);
      fillOval(pen, css(brighten(colours.linen, 0.85)), x, height / 2, 7);
      fillOval(pen, css(colours.linen), x, height / 2, 5);
    }
  },
  [FurnitureKind.Wardrobe]: ({ pen, width, height }) => {
    box(pen, colours.darkWood, 0, 0, width, height);
    line(pen, brighten(colours.darkWood, 0.6), width / 2, 4, width / 2, height - 3);
    for (const x of [-4, 4]) fillOval(pen, css(colours.lamp), width / 2 + x, height - 8, 1.5);
  },
  [FurnitureKind.Shelf]: ({ pen, random, width, height }) => {
    box(pen, colours.darkWood, 0, 5, width, height - 10);
    for (let x = 4; x < width - 8; x += 9) {
      if (random() < 0.3) continue;
      const deep = 8 + random() * 7;
      box(pen, pickFrom<Rgb>(colours.goods, random()), x, 9, 7, deep);
    }
  },
  [FurnitureKind.Counter]: ({ pen, random, width, height }) => {
    box(pen, colours.linen, 0, 4, width, height - 8);
    box(pen, colours.wood, 3, 7, width - 6, height - 14);
    const till = 12 + random() * (width - 36);
    box(pen, colours.darkMetal, till, 9, 16, 13);
    pen.fillStyle = css(colours.screen);
    pen.fillRect(till + 4, 12, 8, 4);
  },
  [FurnitureKind.Crate]: ({ pen, random, width, height }) => {
    const inset = 1 + random() * 3;
    const [w, h] = [width - inset * 2, height - inset * 2];
    const wood = random() < 0.6 ? colours.cardboard : colours.armyGreen;
    box(pen, wood, inset, inset, w, h);
    const dark = brighten(wood, 0.7);
    line(pen, dark, inset + 5, inset + 5, inset + w - 5, inset + h - 7);
    line(pen, dark, inset + w - 5, inset + 5, inset + 5, inset + h - 7);
  },
  [FurnitureKind.Desk]: ({ pen, random, width, height }) => {
    box(pen, colours.wood, 0, 2, width, height - 4);
    const left = width * (0.2 + random() * 0.35);
    box(pen, colours.darkMetal, left, 6, 22, 9);
    pen.fillStyle = css(colours.screen);
    pen.fillRect(left + 3, 10, 16, 3);
    pen.fillStyle = css(colours.linen);
    pen.fillRect(left < width / 2 ? width - 22 : 8, 14, 10, 13);
  },
  [FurnitureKind.GunRack]: ({ pen, random, width, height }) => {
    box(pen, colours.armyGreen, 0, 3, width, height - 6);
    for (let x = 10; x < width - 6; x += 13) {
      if (random() < 0.25) continue;
      pen.fillStyle = css(colours.darkMetal);
      pen.fillRect(x, 6, 3, height - 14);
      pen.fillStyle = css(colours.darkWood);
      pen.fillRect(x - 1.5, height - 17, 6, 9);
    }
  },
  [FurnitureKind.Locker]: ({ pen, width, height }) => {
    box(pen, colours.metal, 0, 0, width, height);
    line(pen, brighten(colours.metal, 0.6), width / 2, 3, width / 2, height - 3);
    pen.fillStyle = css(brighten(colours.metal, 0.6));
    for (const y of [height - 13, height - 9]) {
      pen.fillRect(5, y, width / 2 - 9, 1.5);
      pen.fillRect(width / 2 + 4, y, width / 2 - 9, 1.5);
    }
  },
  [FurnitureKind.Car]: ({ pen, random, width, height }) => {
    const paint = pickFrom<Rgb>(colours.paint, random());
    const [left, wide] = [9, width - 18];
    pen.fillStyle = css(colours.rubber);
    for (const y of [16, height - 34]) {
      pen.fillRect(left - 4, y, 8, 18);
      pen.fillRect(left + wide - 4, y, 8, 18);
    }
    box(pen, paint, left, 0, wide, height, 10);
    // From the back: rear window, roof, windscreen, then the bonnet and its lights.
    box(pen, colours.glass, left + 7, 14, wide - 14, 10);
    box(pen, brighten(paint, 1.12), left + 6, 24, wide - 12, 34);
    box(pen, colours.glass, left + 6, 58, wide - 12, 15);
    line(pen, brighten(paint, 0.75), left + 12, 80, left + 12, height - 8);
    line(pen, brighten(paint, 0.75), left + wide - 12, 80, left + wide - 12, height - 8);
    for (const x of [left + 9, left + wide - 9]) {
      fillOval(pen, css(colours.lamp), x, height - 4, 5, 2.5);
      fillOval(pen, css(colours.warning), x, 3, 5, 2);
    }
  },
  [FurnitureKind.Workbench]: ({ pen, random, width, height }) => {
    box(pen, colours.wood, 0, 2, width, height - 4);
    // A vice, and tools left lying about.
    box(pen, colours.metal, 5, 7, 13, 12);
    for (let x = 28; x < width - 8; x += 12) {
      const y = 9 + random() * 5;
      line(pen, colours.darkMetal, x, y, x + random() * 7, y + 11, 3);
      fillOval(pen, css(colours.warning), x, y, 2);
    }
  },
  [FurnitureKind.Tyres]: ({ pen, random, width, height }) => {
    for (const [x, y] of [
      [0.33, 0.35],
      [0.68, 0.45],
      [0.42, 0.7],
    ] as const) {
      const [atX, atY] = [width * x + random() * 3, height * y];
      fillOval(pen, css(colours.rubber), atX, atY, 10);
      fillOval(pen, css(brighten(colours.rubber, 1.7)), atX, atY, 7.5);
      fillOval(pen, css(colours.rubber), atX, atY, 5);
    }
  },
  [FurnitureKind.Mast]: ({ pen, width, height }) => {
    box(pen, colours.darkMetal, 0, 0, width, height);
    const [middleX, middleY] = [width / 2, height / 2];
    // Looking down the tower, each frame is higher up and further in.
    for (const reach of [32, 22, 13]) {
      pen.strokeStyle = css(brighten(colours.metal, 1.5 - reach / 45));
      pen.lineWidth = 3;
      pen.strokeRect(middleX - reach, middleY - reach, reach * 2, reach * 2);
    }
    line(pen, colours.metal, middleX - 32, middleY - 32, middleX + 32, middleY + 32, 2);
    line(pen, colours.metal, middleX + 32, middleY - 32, middleX - 32, middleY + 32, 2);
    fillOval(pen, css(brighten(colours.warning, 0.7)), middleX, middleY, 8);
    fillOval(pen, css(colours.warning), middleX, middleY, 5);
  },
  [FurnitureKind.Planter]: ({ pen, random, width, height }) => {
    box(pen, street.concrete, 0, 4, width, height - 8);
    box(pen, colours.darkWood, 4, 8, width - 8, height - 16);
    for (let x = 10; x < width - 6; x += 9) {
      const y = height / 2 + (random() - 0.5) * 5;
      fillBlob(pen, random, css(colours.leaf), x, y, 7 + random() * 2);
      fillBlob(pen, random, css(brighten(colours.leaf, 1.4)), x - 2, y - 2, 3.5);
    }
  },
  [FurnitureKind.Barrier]: ({ pen, width, height }) => {
    box(pen, street.concrete, 0, 8, width, height - 16);
    pen.fillStyle = css(colours.lamp);
    for (let x = 6; x < width - 10; x += 16) pen.fillRect(x, height / 2 - 3, 8, 6);
  },
};

export function paintFurniture(pen: CanvasRenderingContext2D, map: GameMap): void {
  for (const piece of map.furniture) paintPiece(pen, map, piece);
}

function paintPiece(
  pen: CanvasRenderingContext2D,
  { size, artSeed }: GameMap,
  { kind, facing, x, y, width, height }: Furniture,
): void {
  const [across, down] = [width * tileSize - MARGIN * 2, height * tileSize - MARGIN * 2];
  const [left, top] = [x * tileSize + MARGIN, y * tileSize + MARGIN];
  pen.fillStyle = palette.shadow;
  pen.fillRect(left + 5, top + 5, across, down);

  const [wide, deep] = isSideways(facing) ? [down, across] : [across, down];
  pen.save();
  pen.translate(left + across / 2, top + down / 2);
  pen.rotate((facing * Math.PI) / 2);
  pen.translate(-wide / 2, -deep / 2);
  const random = createRandom(artSeed + Seed.FurnitureLook + (y * size + x) * 1000);
  PAINT[kind]({ pen, random, width: wide, height: deep });
  pen.restore();
}

/** A solid shape seen from above, with a darker rim. */
function box(
  pen: CanvasRenderingContext2D,
  colour: Rgb,
  x: number,
  y: number,
  width: number,
  height: number,
  roundness = 3,
): void {
  pen.fillStyle = css(brighten(colour, 0.65));
  pen.beginPath();
  pen.roundRect(x, y, width, height, roundness);
  pen.fill();
  pen.fillStyle = css(colour);
  pen.beginPath();
  pen.roundRect(x + 1.5, y + 1.5, width - 3, height - 3, Math.max(0, roundness - 1.5));
  pen.fill();
}

function line(
  pen: CanvasRenderingContext2D,
  colour: Rgb,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  thickness = 2,
): void {
  pen.strokeStyle = css(colour);
  pen.lineWidth = thickness;
  pen.beginPath();
  pen.moveTo(fromX, fromY);
  pen.lineTo(toX, toY);
  pen.stroke();
}
