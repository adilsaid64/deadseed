import {
  createRandom,
  type GameMap,
  isBuilt,
  pointNoise,
  smoothNoise,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { type BiomeColours, palette } from "../../palette.ts";
import { newCanvas } from "../canvas.ts";
import { brighten, coloursOf, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";
import {
  type BuildingStyle,
  floorColour,
  paintFurnishings,
  paintWalls,
  styleBuildings,
} from "./buildings.ts";
import { forEachTile } from "./forEachTile.ts";
import { paintFurniture } from "./furniture.ts";
import { SCENERY } from "./scenery.ts";
import { paintSigns } from "./signs.ts";
import type { Square } from "./terrain.ts";

const { shoreWidth, tileSize } = tuning.world;
/** The ground is made of chunky squares this wide. */
const SQUARE = 5;
const SQUARES_PER_TILE = tileSize / SQUARE;
/** How far from land each part of the water reaches, in tiles. The foam is one square wide. */
const SHORE = shoreWidth / tileSize;
const FOAM = SHORE + SQUARE / tileSize;
const SHALLOWS = 1.2;

/** Paints the whole map's ground and buildings once. A much bigger world will need painting in parts. */
export function paintGround(scene: Scene, map: GameMap): GameObjects.Image {
  const width = map.size * tileSize;
  const texture = newCanvas(scene, "ground", width, width);
  const pen = texture.context;
  const colours = coloursOf(map);
  const styles = styleBuildings(map);
  pen.imageSmoothingEnabled = false;
  pen.drawImage(paintSquares(map, colours, styles), 0, 0, width, width);
  paintGroundDetails(pen, map, colours);
  paintFurnishings(pen, map, styles);
  paintFurniture(pen, map);
  paintWalls(pen, map, styles);
  if (!SCENERY[map.biome].hasNeon) paintSigns(pen, map);
  texture.refresh();
  return scene.add.image(0, 0, "ground").setOrigin(0);
}

type Styles = readonly (BuildingStyle | undefined)[];

function paintSquares(map: GameMap, colours: BiomeColours, styles: Styles): HTMLCanvasElement {
  const across = map.size * SQUARES_PER_TILE;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = across;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const image = pen.createImageData(across, across);
  for (let y = 0; y < across; y++) {
    for (let x = 0; x < across; x++) {
      const [red, green, blue] = squareColour(map, colours, styles, x, y);
      const start = (y * across + x) * 4;
      image.data[start] = red;
      image.data[start + 1] = green;
      image.data[start + 2] = blue;
      image.data[start + 3] = 255;
    }
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

function squareColour(
  map: GameMap,
  colours: BiomeColours,
  styles: Styles,
  x: number,
  y: number,
): Rgb {
  const { artSeed: seed } = map;
  const tileX = x / SQUARES_PER_TILE;
  const tileY = y / SQUARES_PER_TILE;
  const tileNear = (nearX: number, nearY: number): Tile =>
    tileAt(map, clampTile(map, nearX), clampTile(map, nearY));

  // Nudging where each square looks gives lakes and roads a ragged edge. Buildings stay straight.
  const { raggedness, openGround, road } = SCENERY[map.biome].terrain;
  const nudge = (from: number, which: number): number =>
    (smoothNoise(tileX * 1.7 + from, tileY * 1.7, seed + which) - 0.5) * raggedness;
  const [nudgeX, nudgeY] = [nudge(0, Seed.ShoreAcross), nudge(40, Seed.ShoreDown)];
  let tile = groundAt(map, styles, Math.floor(tileX), Math.floor(tileY));
  if (!isBuilt(tile)) {
    const nudged = tileNear(tileX + nudgeX, tileY + nudgeY);
    if (!isBuilt(nudged)) tile = nudged;
  }

  const brightness =
    0.88 +
    smoothNoise(tileX / 3, tileY / 3, seed + Seed.GroundLight) * 0.2 +
    (pointNoise(x, y, seed + Seed.GroundGrain) - 0.5) * 0.09;
  const square: Square = { colours, seed, x, y, perTile: SQUARES_PER_TILE };
  const colour = (): Rgb => {
    switch (tile) {
      case Tile.Grass:
      case Tile.Tree:
        return openGround(square);
      case Tile.Road:
        return road(square);
      case Tile.Water: {
        const near = (reach: number): boolean =>
          [
            [reach, 0],
            [-reach, 0],
            [0, reach],
            [0, -reach],
          ].some(
            ([across = 0, down = 0]) =>
              tileNear(tileX + nudgeX + across, tileY + nudgeY + down) !== Tile.Water,
          );
        if (near(SHORE)) return colours.shore;
        if (near(FOAM)) return palette.foam;
        return brighten(colours.water, near(SHALLOWS) ? 1.2 : 0.95);
      }
      case Tile.Wall:
        return palette.underWall;
      case Tile.Floor:
      case Tile.Door:
      case Tile.Furniture: {
        const style = styles[Math.floor(tileY) * map.size + Math.floor(tileX)];
        return style ? floorColour(style, x, y, SQUARES_PER_TILE) : palette.floors.tiles;
      }
    }
  };
  return brighten(colour(), brightness);
}

/** What is on a tile, or under it if it is a car or anything else that stands outside. */
function groundAt(map: GameMap, styles: Styles, x: number, y: number): Tile {
  const isIndoors = styles[y * map.size + x] !== undefined;
  let beside = x;
  // There is always open ground round these.
  while (!isIndoors && tileAt(map, beside, y) === Tile.Furniture) beside--;
  return tileAt(map, beside, y);
}

function paintGroundDetails(
  pen: CanvasRenderingContext2D,
  map: GameMap,
  colours: BiomeColours,
): void {
  const { details } = SCENERY[map.biome].terrain;
  forEachTile(map, ({ tile, x, y, left, top }) => {
    const paint = details[tile];
    if (!paint) return;
    const random = createRandom(map.artSeed ^ Math.imul(y * map.size + x + 1, 2654435761));
    const spot = (): [number, number] => [
      left + (0.1 + random() * 0.8) * tileSize,
      top + (0.1 + random() * 0.8) * tileSize,
    ];
    paint({ pen, map, colours, x, y, left, top, random, spot });
  });
}

function clampTile(map: GameMap, position: number): number {
  return Math.max(0, Math.min(map.size - 1, Math.floor(position)));
}
