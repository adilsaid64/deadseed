import { createRandom, type GameMap, pointNoise, Tile, tileAt, tuning } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { biomeColours, palette } from "../palette.ts";
import { newCanvas } from "./canvas.ts";

const { tileSize } = tuning.world;
const SHAPES = 4;
const WIDTH = 84;

/** Draws a few tree shapes, then plants one on every tree tile. */
export function plantTrees(scene: Scene, map: GameMap): GameObjects.Image[] {
  for (let shape = 0; shape < SHAPES; shape++) drawTree(scene, map, shape);
  const trees: GameObjects.Image[] = [];
  for (let y = 0; y < map.size; y++) {
    for (let x = 0; x < map.size; x++) {
      if (tileAt(map, x, y) !== Tile.Tree) continue;
      const nudgeX = (pointNoise(x, y, map.seed + 1) - 0.5) * 10;
      const nudgeY = (pointNoise(x, y, map.seed + 2) - 0.5) * 10;
      const shape = Math.floor(pointNoise(x, y, map.seed + 6) * SHAPES);
      trees.push(
        scene.add.image((x + 0.5) * tileSize + nudgeX, (y + 0.5) * tileSize + nudgeY, key(shape)),
      );
    }
  }
  return trees;
}

function drawTree(scene: Scene, map: GameMap, shape: number): void {
  const texture = newCanvas(scene, key(shape), WIDTH, WIDTH);
  const pen = texture.context;
  const random = createRandom(map.seed + shape);
  const blob = (x: number, y: number, radius: number, colour: string): void => {
    const corners = 9;
    pen.fillStyle = colour;
    pen.beginPath();
    for (let corner = 0; corner < corners; corner++) {
      const angle = (corner / corners) * Math.PI * 2;
      const reach = radius * (0.82 + random() * 0.3);
      pen.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    pen.closePath();
    pen.fill();
  };
  const [dark, middle, light] = biomeColours[map.biome.id].leaves;
  blob(48, 50, 28, palette.shadow);
  blob(42, 42, 29, dark);
  blob(39, 38, 22, middle);
  blob(35, 33, 11, light);
  blob(48, 42, 6, light);
  texture.refresh();
}

function key(shape: number): string {
  return `tree-${shape}`;
}
