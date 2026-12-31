import { type GameMap, isBuilt, Tile, tileAt, tuning } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { palette } from "../../../palette.ts";
import { newCanvas } from "../../canvas.ts";
import { css, type Rgb } from "../../colour.ts";
import { forEachTile } from "../forEachTile.ts";
import { GLOW, lightOf } from "./light.ts";

const { tileSize } = tuning.world;

/** Glows are soft, so they are drawn small and stretched. */
const WORLD_PIXELS_PER_DOT = 2;
/** How far a tube is from the edge of its wall. */
const INSET = 3;

/** Tubes of light round every building, and along the canal, in one picture as big as the map. */
export function drawTubes(scene: Scene, map: GameMap): GameObjects.Image {
  const width = (map.size * tileSize) / WORLD_PIXELS_PER_DOT;
  const texture = newCanvas(scene, "neon", width, width);
  const pen = texture.context;
  pen.scale(1 / WORLD_PIXELS_PER_DOT, 1 / WORLD_PIXELS_PER_DOT);
  paintBuildings(pen, map);
  paintBanks(pen, map);
  texture.refresh();
  return scene.add.image(0, 0, "neon").setOrigin(0).setScale(WORLD_PIXELS_PER_DOT);
}

function paintBuildings(pen: CanvasRenderingContext2D, map: GameMap): void {
  for (const building of map.buildings) {
    const outline = new Path2D();
    const { x: left, y: top, width, height } = building;
    for (let y = top; y < top + height; y++) {
      for (let x = left; x < left + width; x++) {
        if (tileAt(map, x, y) !== Tile.Wall) continue;
        addSides(outline, x, y, INSET, (nearX, nearY) => !isBuilt(tileAt(map, nearX, nearY)));
      }
    }
    paintTube(pen, outline, lightOf(map, building));
  }
}

function paintBanks(pen: CanvasRenderingContext2D, map: GameMap): void {
  const banks = new Path2D();
  forEachTile(map, ({ tile, x, y }) => {
    if (tile !== Tile.Water) return;
    addSides(banks, x, y, 0, (nearX, nearY) => tileAt(map, nearX, nearY) !== Tile.Water);
  });
  paintTube(pen, banks, palette.neon.water);
}

/** Adds a line along each side of a tile that faces somewhere wanted. */
function addSides(
  path: Path2D,
  x: number,
  y: number,
  inset: number,
  isWanted: (nearX: number, nearY: number) => boolean,
): void {
  const [left, top] = [x * tileSize, y * tileSize];
  const [right, bottom] = [left + tileSize, top + tileSize];
  const add = (fromX: number, fromY: number, toX: number, toY: number): void => {
    path.moveTo(fromX, fromY);
    path.lineTo(toX, toY);
  };
  if (isWanted(x, y - 1)) add(left, top + inset, right, top + inset);
  if (isWanted(x, y + 1)) add(left, bottom - inset, right, bottom - inset);
  if (isWanted(x - 1, y)) add(left + inset, top, left + inset, bottom);
  if (isWanted(x + 1, y)) add(right - inset, top, right - inset, bottom);
}

/** A bright line with a glow round it. */
function paintTube(pen: CanvasRenderingContext2D, path: Path2D, colour: Rgb): void {
  pen.save();
  pen.lineCap = "square";
  pen.strokeStyle = pen.shadowColor = css(colour);
  // Measured in the canvas's own dots, whatever its scale.
  pen.shadowBlur = GLOW / WORLD_PIXELS_PER_DOT;
  pen.lineWidth = 4;
  pen.stroke(path);
  pen.restore();
}
