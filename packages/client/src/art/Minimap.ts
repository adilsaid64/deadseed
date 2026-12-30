import { type GameMap, type Point, Tile, tuning } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { coloursOf, css } from "./colour.ts";
import { coatColour } from "./people/look.ts";
import { forEachTile } from "./world/forEachTile.ts";

/** Someone to show, in the colour of their coat. */
export interface Marker extends Point {
  readonly coat: number;
}

/** The whole map in a corner of the screen. Only shows people you can see. */
export class Minimap {
  readonly #pen: CanvasRenderingContext2D;
  readonly #terrain: HTMLCanvasElement;
  readonly #map: GameMap;

  constructor(canvas: HTMLCanvasElement, map: GameMap) {
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("This browser can't draw");
    this.#pen = pen;
    this.#map = map;
    this.#terrain = drawTerrain(map);
  }

  draw(self: Marker, others: readonly Marker[]): void {
    const { width, height } = this.#pen.canvas;
    this.#pen.imageSmoothingEnabled = false;
    this.#pen.drawImage(this.#terrain, 0, 0, width, height);
    for (const other of others) this.#mark(other, palette.minimap.otherOutline);
    this.#mark(self, palette.minimap.selfOutline);
  }

  #mark(marker: Marker, outline: string): void {
    this.#dot(marker, 7, outline);
    this.#dot(marker, 5, css(coatColour(marker.coat)));
  }

  #dot({ x, y }: Point, size: number, colour: string): void {
    const scale = this.#pen.canvas.width / (this.#map.size * tuning.world.tileSize);
    this.#pen.fillStyle = colour;
    this.#pen.fillRect(x * scale - size / 2, y * scale - size / 2, size, size);
  }
}

function drawTerrain(map: GameMap): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = map.size;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const colours = coloursOf(map);
  const dim = (rgb: readonly number[]): string => `rgb(${rgb.map((part) => part * 0.72)})`;
  const tileColours: Readonly<Record<Tile, string>> = {
    [Tile.Grass]: dim(colours.grass),
    [Tile.Road]: dim(colours.road),
    [Tile.Water]: dim(colours.water),
    [Tile.Tree]: css(colours.leaves[0]),
    [Tile.Wall]: palette.wallOnMinimap,
    [Tile.Floor]: dim(palette.floorOnMinimap),
    [Tile.Furniture]: dim(palette.furnitureOnMinimap),
  };
  forEachTile(map, ({ tile, x, y }) => {
    pen.fillStyle = tileColours[tile];
    pen.fillRect(x, y, 1, 1);
  });
  return canvas;
}
