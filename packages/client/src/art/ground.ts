import { type GameMap, pointNoise, smoothNoise, Tile, tileAt, tuning } from "@deadseed/shared";
import type { Scene } from "phaser";
import { biomeColours, palette } from "../palette.ts";
import { newCanvas } from "./canvas.ts";

const { tileSize } = tuning.world;
/** The ground is made of chunky squares this wide. */
const SQUARE = 5;
const SQUARES_PER_TILE = tileSize / SQUARE;

/** Paints the whole map's ground and walls once. A much bigger world will need painting in parts. */
export function paintGround(scene: Scene, key: string, map: GameMap): void {
  const width = map.size * tileSize;
  const texture = newCanvas(scene, key, width, width);
  const pen = texture.context;
  pen.imageSmoothingEnabled = false;
  pen.drawImage(paintSquares(map), 0, 0, width, width);
  paintWalls(pen, map);
  texture.refresh();
}

function paintSquares(map: GameMap): HTMLCanvasElement {
  const across = map.size * SQUARES_PER_TILE;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = across;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  const image = pen.createImageData(across, across);
  for (let y = 0; y < across; y++) {
    for (let x = 0; x < across; x++) {
      const [red, green, blue] = squareColour(map, x, y);
      image.data.set([red, green, blue, 255], (y * across + x) * 4);
    }
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

function squareColour(map: GameMap, x: number, y: number): [number, number, number] {
  const { seed } = map;
  const colours = biomeColours[map.biome.id];
  const tileX = x / SQUARES_PER_TILE;
  const tileY = y / SQUARES_PER_TILE;
  const tileNear = (nearX: number, nearY: number): Tile =>
    tileAt(map, clampTile(map, nearX), clampTile(map, nearY));

  // Nudging where each square looks gives lakes and roads a ragged edge. Buildings stay straight.
  const nudgeX = smoothNoise(tileX * 1.7, tileY * 1.7, seed + 3) - 0.5;
  const nudgeY = smoothNoise(tileX * 1.7 + 40, tileY * 1.7, seed + 4) - 0.5;
  let tile = tileNear(tileX, tileY);
  if (!isBuilding(tile)) {
    const nudged = tileNear(tileX + nudgeX, tileY + nudgeY);
    if (!isBuilding(nudged)) tile = nudged;
  }

  let brightness =
    0.88 +
    smoothNoise(tileX / 3, tileY / 3, seed + 5) * 0.2 +
    (pointNoise(x, y, seed) - 0.5) * 0.09;
  if (tile === Tile.Floor && (x % SQUARES_PER_TILE === 0 || y % SQUARES_PER_TILE === 0)) {
    brightness *= 0.86;
  }
  if (tile === Tile.Road && pointNoise(x >> 1, y >> 1, seed + 8) > 0.93) brightness *= 0.8;

  const isShore =
    tile === Tile.Water &&
    [
      [0.45, 0],
      [-0.45, 0],
      [0, 0.45],
      [0, -0.45],
    ].some(([dx = 0, dy = 0]) => tileNear(tileX + nudgeX + dx, tileY + nudgeY + dy) !== Tile.Water);
  const [red, green, blue] = isShore ? colours.shore : tileColour(tile, colours);
  return [red * brightness, green * brightness, blue * brightness];
}

function tileColour(
  tile: Tile,
  colours: (typeof biomeColours)["town"],
): readonly [number, number, number] {
  switch (tile) {
    case Tile.Road:
      return colours.road;
    case Tile.Water:
      return colours.water;
    case Tile.Wall:
      return palette.underWall;
    case Tile.Floor:
      return palette.floor;
    case Tile.Grass:
    case Tile.Tree:
      return colours.grass;
  }
}

/** Light comes from the top left, so shadows fall to the bottom right. */
function paintWalls(pen: CanvasRenderingContext2D, map: GameMap): void {
  const isWall = (x: number, y: number): boolean => tileAt(map, x, y) === Tile.Wall;
  const walls: [number, number][] = [];
  for (let y = 0; y < map.size; y++) {
    for (let x = 0; x < map.size; x++) if (isWall(x, y)) walls.push([x, y]);
  }

  pen.fillStyle = palette.shadow;
  for (const [x, y] of walls) {
    pen.fillRect(x * tileSize + 12, y * tileSize + 12, tileSize, tileSize);
  }
  for (const [x, y] of walls) {
    const left = x * tileSize;
    const top = y * tileSize;
    const isLighter = pointNoise(x, y, map.seed) > 0.5;
    pen.fillStyle = isLighter ? palette.wall.top : palette.wall.topDarker;
    pen.fillRect(left, top, tileSize, tileSize);
    const showsFace = !isWall(x, y + 1);
    if (showsFace) {
      pen.fillStyle = palette.wall.face;
      pen.fillRect(left, top + 26, tileSize, 14);
      pen.fillStyle = palette.wall.mortar;
      pen.fillRect(left, top + 32, tileSize, 2);
      pen.fillRect(left + (isLighter ? 10 : 24), top + 26, 2, 6);
      pen.fillRect(left + (isLighter ? 28 : 12), top + 34, 2, 6);
    }
    pen.fillStyle = palette.wall.edge;
    if (!isWall(x, y - 1)) pen.fillRect(left, top, tileSize, 4);
    if (!isWall(x - 1, y)) pen.fillRect(left, top, 4, showsFace ? 26 : tileSize);
  }
}

function isBuilding(tile: Tile): boolean {
  return tile === Tile.Floor || tile === Tile.Wall;
}

function clampTile(map: GameMap, position: number): number {
  return Math.max(0, Math.min(map.size - 1, Math.floor(position)));
}
