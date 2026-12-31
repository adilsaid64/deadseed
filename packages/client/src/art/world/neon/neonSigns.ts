import {
  type Building,
  createRandom,
  type GameMap,
  isLandmark,
  type Random,
} from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { palette } from "../../../palette.ts";
import { css, type Rgb } from "../../colour.ts";
import { newPicture } from "../../pictures.ts";
import { Seed } from "../../seeds.ts";
import { SYMBOLS, signSpots } from "../signs.ts";
import { GLOW, lightOf } from "./light.ts";

const { neon } = palette;

/** The lines a letter can be made of, and how likely each is. */
const STROKES = [
  [1, -5, -7, 5, -7],
  [0.7, 0, -7, 0, 7],
  [0.5, -5, 0, 5, 0],
  [0.6, -5, 7, 5, 7],
  [0.4, -5, -7, -5, 7],
  [0.4, 5, -7, 5, 7],
  [0.3, 0, 0, -5, 7],
] as const;

/** Landmarks have their symbol on every side. Anywhere else has some writing at the front. */
export function hangSigns(scene: Scene, map: GameMap): GameObjects.Image[] {
  return map.buildings.flatMap((building, index) => signsFor(scene, map, building, index));
}

function signsFor(
  scene: Scene,
  map: GameMap,
  building: Building,
  index: number,
): GameObjects.Image[] {
  const { kind } = building;
  const colour = lightOf(map, building);
  if (isLandmark(kind)) {
    const draw = (pen: CanvasRenderingContext2D): void => {
      paintBoard(pen, colour, 30);
      SYMBOLS[kind](pen, css(colour), css(neon.core));
    };
    return signSpots(map, building).map(({ x, y }) =>
      newPicture(scene, `neon/${kind}`, draw).setPosition(x, y),
    );
  }
  const [, spot] = signSpots(map, building);
  if (!spot) return [];
  const random = createRandom(map.artSeed + Seed.NeonSign + index * 31);
  const sign = newPicture(scene, `neon/sign-${index}`, (pen) => paintWords(pen, random, colour));
  return [sign.setPosition(spot.x, spot.y)];
}

function paintBoard(
  pen: CanvasRenderingContext2D,
  colour: Rgb,
  width: number,
  height = width,
): void {
  pen.save();
  pen.fillStyle = css(neon.board);
  pen.strokeStyle = pen.shadowColor = css(colour);
  pen.shadowBlur = GLOW;
  pen.lineWidth = 2.5;
  pen.beginPath();
  pen.roundRect(-width / 2, -height / 2, width, height, 4);
  pen.fill();
  pen.stroke();
  pen.restore();
}

/** Three made-up letters, so that nobody has to be able to read them. */
function paintWords(pen: CanvasRenderingContext2D, random: Random, colour: Rgb): void {
  paintBoard(pen, colour, 58, 24);
  pen.strokeStyle = css(neon.core);
  pen.lineWidth = 2;
  pen.lineCap = "round";
  for (const middle of [-17, 0, 17]) {
    pen.beginPath();
    for (const [chance, fromX, fromY, toX, toY] of STROKES) {
      if (random() > chance) continue;
      pen.moveTo(middle + fromX, fromY);
      pen.lineTo(middle + toX, toY);
    }
    pen.stroke();
  }
}
