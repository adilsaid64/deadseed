import {
  type Building,
  BuildingKind,
  type GameMap,
  isLandmark,
  type Landmark,
  type Point,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { css, type Rgb } from "../colour.ts";

const { tileSize } = tuning.world;
const { signs } = palette;
const BOARD = 24;

/** Draws a symbol around 0, 0, inside a board. The second colour is for its details. */
type PaintSymbol = (pen: CanvasRenderingContext2D, colour: string, details: string) => void;

export const SYMBOLS: Readonly<Record<Landmark, PaintSymbol>> = {
  [BuildingKind.Hospital]: (pen, colour) => {
    pen.fillStyle = colour;
    pen.fillRect(-3, -9, 6, 18);
    pen.fillRect(-9, -3, 18, 6);
  },
  [BuildingKind.Armoury]: (pen, colour, details) => {
    // Three bullets.
    for (const x of [-7, 0, 7]) {
      fillOval(pen, colour, x, -4, 2.5, 5);
      pen.fillStyle = details;
      pen.fillRect(x - 2.5, -2, 5, 9);
    }
  },
  [BuildingKind.Garage]: (pen, colour, details) => {
    // A wheel.
    fillOval(pen, details, 0, 0, 10);
    fillOval(pen, colour, 0, 0, 6);
    fillOval(pen, details, 0, 0, 2);
  },
  [BuildingKind.RadioTower]: (pen, colour) => {
    // A signal spreading upwards.
    pen.strokeStyle = colour;
    pen.lineWidth = 2.5;
    for (const reach of [5, 9, 13]) {
      pen.beginPath();
      pen.arc(0, 7, reach, Math.PI * 1.22, Math.PI * 1.78);
      pen.stroke();
    }
    fillOval(pen, colour, 0, 7, 2.5);
  },
};

const COLOURS: Readonly<Record<Landmark, Rgb>> = {
  [BuildingKind.Hospital]: signs.hospital,
  [BuildingKind.Armoury]: signs.armoury,
  [BuildingKind.Garage]: signs.garage,
  [BuildingKind.RadioTower]: signs.radio,
};

/** Painted boards on the outside of each landmark. */
export function paintSigns(pen: CanvasRenderingContext2D, map: GameMap): void {
  for (const building of map.buildings) {
    if (!isLandmark(building.kind)) continue;
    const [paintSymbol, colour] = [SYMBOLS[building.kind], COLOURS[building.kind]];
    for (const { x, y } of signSpots(map, building)) {
      pen.save();
      pen.translate(x, y);
      paintBoard(pen);
      paintSymbol(pen, css(colour), css(signs.dark));
      pen.restore();
    }
  }
}

/** In the middle of each side of a building, or as near as there is wall to hang something on. */
export function signSpots(map: GameMap, building: Building): Point[] {
  return sidesOf(building).flatMap((side) => {
    const wall = side.find(([x, y]) => tileAt(map, x, y) === Tile.Wall);
    return wall ? [{ x: (wall[0] + 0.5) * tileSize, y: (wall[1] + 0.5) * tileSize - 3 }] : [];
  });
}

function paintBoard(pen: CanvasRenderingContext2D): void {
  const half = BOARD / 2;
  pen.fillStyle = css(signs.dark);
  pen.fillRect(-half - 2, -half - 2, BOARD + 4, BOARD + 4);
  pen.fillStyle = css(signs.board);
  pen.fillRect(-half, -half, BOARD, BOARD);
}

/** The tiles along each side, the most central first. */
function sidesOf({ x, y, width, height }: Building): [x: number, y: number][][] {
  const fromMiddle = (length: number): number[] =>
    Array.from({ length }, (_, along) => along).sort(
      (a, b) => Math.abs(a - (length - 1) / 2) - Math.abs(b - (length - 1) / 2),
    );
  return [
    fromMiddle(width).map((along) => [x + along, y]),
    fromMiddle(width).map((along) => [x + along, y + height - 1]),
    fromMiddle(height).map((along) => [x, y + along]),
    fromMiddle(height).map((along) => [x + width - 1, y + along]),
  ];
}
