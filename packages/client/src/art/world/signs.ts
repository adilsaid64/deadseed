import {
  type Building,
  BuildingKind,
  type GameMap,
  isLandmark,
  type Landmark,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { css } from "../colour.ts";

const { tileSize } = tuning.world;
const { signs } = palette;
const BOARD = 24;

/** Draws a symbol around 0, 0, inside a board. */
type PaintSymbol = (pen: CanvasRenderingContext2D) => void;

const SYMBOLS: Readonly<Record<Landmark, PaintSymbol>> = {
  [BuildingKind.Hospital]: (pen) => {
    pen.fillStyle = css(signs.hospital);
    pen.fillRect(-3, -9, 6, 18);
    pen.fillRect(-9, -3, 18, 6);
  },
  [BuildingKind.Armoury]: (pen) => {
    // Three bullets.
    for (const x of [-7, 0, 7]) {
      fillOval(pen, css(signs.armoury), x, -4, 2.5, 5);
      pen.fillStyle = css(signs.dark);
      pen.fillRect(x - 2.5, -2, 5, 9);
    }
  },
  [BuildingKind.Garage]: (pen) => {
    // A wheel.
    fillOval(pen, css(signs.dark), 0, 0, 10);
    fillOval(pen, css(signs.garage), 0, 0, 6);
    fillOval(pen, css(signs.dark), 0, 0, 2);
  },
  [BuildingKind.RadioTower]: (pen) => {
    // A signal spreading upwards.
    pen.strokeStyle = css(signs.radio);
    pen.lineWidth = 2.5;
    for (const reach of [5, 9, 13]) {
      pen.beginPath();
      pen.arc(0, 7, reach, Math.PI * 1.22, Math.PI * 1.78);
      pen.stroke();
    }
    fillOval(pen, css(signs.radio), 0, 7, 2.5);
  },
};

/** Landmarks have one in the middle of each side, or as near as there is wall to hang it on. */
export function paintSigns(pen: CanvasRenderingContext2D, map: GameMap): void {
  for (const building of map.buildings) {
    if (!isLandmark(building.kind)) continue;
    const paintSymbol = SYMBOLS[building.kind];
    for (const side of sidesOf(building)) {
      const spot = side.find(([x, y]) => tileAt(map, x, y) === Tile.Wall);
      if (!spot) continue;
      const [x, y] = spot;
      pen.save();
      pen.translate((x + 0.5) * tileSize, (y + 0.5) * tileSize - 3);
      paintBoard(pen);
      paintSymbol(pen);
      pen.restore();
    }
  }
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
