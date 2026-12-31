import {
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
import { brighten, coloursOf, mix, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";
import {
  type BuildingStyle,
  floorColour,
  paintFurnishings,
  paintWalls,
  styleBuildings,
} from "./buildings.ts";
import { paintFurniture } from "./furniture.ts";
import { paintGroundDetails } from "./plants.ts";
import { paintSigns } from "./signs.ts";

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
  paintSigns(pen, map);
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
  const nudgeX = smoothNoise(tileX * 1.7, tileY * 1.7, seed + Seed.ShoreAcross) - 0.5;
  const nudgeY = smoothNoise(tileX * 1.7 + 40, tileY * 1.7, seed + Seed.ShoreDown) - 0.5;
  let tile = tileNear(tileX, tileY);
  if (!isBuilt(tile)) {
    const nudged = tileNear(tileX + nudgeX, tileY + nudgeY);
    if (!isBuilt(nudged)) tile = nudged;
  }

  const brightness =
    0.88 +
    smoothNoise(tileX / 3, tileY / 3, seed + Seed.GroundLight) * 0.2 +
    (pointNoise(x, y, seed + Seed.GroundGrain) - 0.5) * 0.09;
  const colour = (): Rgb => {
    switch (tile) {
      case Tile.Grass:
      case Tile.Tree:
        return grassColour(colours, tileX, tileY, seed);
      case Tile.Road:
        return brighten(
          colours.road,
          pointNoise(x >> 1, y >> 1, seed + Seed.RoadSpots) > 0.93 ? 0.8 : 1,
        );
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

/** Drifts from dry to lush across the map, with ragged patches of each. */
function grassColour(colours: BiomeColours, tileX: number, tileY: number, seed: number): Rgb {
  const wide = smoothNoise(tileX / 7, tileY / 7, seed + Seed.GrassWide);
  const ragged = smoothNoise(tileX * 1.3, tileY * 1.3, seed + Seed.GrassRagged);
  const lushness = wide * 0.75 + ragged * 0.25;
  if (lushness > 0.56) {
    return mix(colours.grass, colours.lushGrass, Math.min(1, (lushness - 0.56) * 7));
  }
  if (lushness < 0.42) {
    return mix(colours.grass, colours.dryGrass, Math.min(1, (0.42 - lushness) * 7));
  }
  return colours.grass;
}

function clampTile(map: GameMap, position: number): number {
  return Math.max(0, Math.min(map.size - 1, Math.floor(position)));
}
