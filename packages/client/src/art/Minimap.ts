import {
  type GameMap,
  isInBuilding,
  middleOfTile,
  type Point,
  Tile,
  tuning,
} from "@deadseed/shared";
import { palette } from "../palette.ts";
import { brighten, coloursOf, css, type Rgb } from "./colour.ts";
import { coatColour } from "./people/look.ts";
import { forEachTile } from "./world/forEachTile.ts";

const { tileSize } = tuning.world;
const FLASH_MS = 500;

/** Someone to show, in the colour of their coat. */
export interface Marker extends Point {
  readonly coat: number;
}

/** A base, in the colour of whoever holds it. */
export interface Territory {
  /** Its place in the map's list of buildings. */
  readonly building: number;
  readonly colour: Rgb;
}

/** What to show on top of the map itself. */
interface Shown {
  readonly self: Marker;
  readonly others: readonly Marker[];
  /** These flash. */
  readonly alarms: readonly Point[];
  readonly territories: readonly Territory[];
}

/** The whole map in a corner of the screen. Only shows people you can see. */
export class Minimap {
  readonly #pen: CanvasRenderingContext2D;
  readonly #terrain: HTMLCanvasElement;
  readonly #map: GameMap;
  /** The colour each base is painted in now. */
  readonly #painted = new Map<number, Rgb>();

  constructor(canvas: HTMLCanvasElement, map: GameMap) {
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("This browser can't draw");
    this.#pen = pen;
    this.#map = map;
    this.#terrain = drawTerrain(map);
  }

  draw({ self, others, alarms, territories }: Shown): void {
    for (const territory of territories) this.#paint(territory);
    const { width, height } = this.#pen.canvas;
    this.#pen.imageSmoothingEnabled = false;
    this.#pen.drawImage(this.#terrain, 0, 0, width, height);
    if (performance.now() % FLASH_MS < FLASH_MS / 2) {
      for (const alarm of alarms) this.#dot(alarm, 10, palette.minimap.alarm);
    }
    for (const other of others) this.#mark(other, palette.minimap.otherOutline);
    this.#mark(self, palette.minimap.selfOutline);
  }

  /** Colours a base's floor in, if that has changed. */
  #paint({ building: index, colour }: Territory): void {
    if (this.#painted.get(index) === colour) return;
    this.#painted.set(index, colour);
    const building = this.#map.buildings[index];
    const pen = this.#terrain.getContext("2d");
    if (!building || !pen) return;
    pen.fillStyle = css(colour);
    forEachTile(this.#map, ({ tile, x, y }) => {
      if (tile === Tile.Floor && isInBuilding(this.#map, building, middleOfTile(x, y))) {
        pen.fillRect(x, y, 1, 1);
      }
    });
  }

  #mark(marker: Marker, outline: string): void {
    this.#dot(marker, 7, outline);
    this.#dot(marker, 5, css(coatColour(marker.coat)));
  }

  #dot({ x, y }: Point, size: number, colour: string): void {
    const scale = this.#pen.canvas.width / (this.#map.size * tileSize);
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
  const tileColours: Readonly<Record<Tile, string>> = {
    [Tile.Grass]: dim(colours.grass),
    [Tile.Road]: dim(colours.road),
    [Tile.Water]: dim(colours.water),
    [Tile.Tree]: css(colours.leaves[0]),
    [Tile.Wall]: palette.wallOnMinimap,
    [Tile.Floor]: dim(palette.floorOnMinimap),
    [Tile.Furniture]: dim(palette.furnitureOnMinimap),
    [Tile.Door]: palette.minimap.door,
  };
  forEachTile(map, ({ tile, x, y }) => {
    pen.fillStyle = tileColours[tile];
    pen.fillRect(x, y, 1, 1);
  });
  return canvas;
}

function dim(rgb: Rgb): string {
  return css(brighten(rgb, 0.72));
}
