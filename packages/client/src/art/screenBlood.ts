import { createRandom, type Random } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { fillOval } from "./canvas.ts";
import { brighten, css } from "./colour.ts";

const SPLASHES = 34;
const POINTS = 26;

interface Splash {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Which way it is from the middle of the screen. */
  readonly angle: number;
}

/**
 * Splashes round the edge of the screen, painted to fit the size the canvas is shown at. The middle
 * is left clear, so you can still see to play.
 */
export function paintScreenBlood(canvas: HTMLCanvasElement): void {
  const { clientWidth: width, clientHeight: height } = canvas;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw");
  // This also wipes what was there before.
  canvas.width = width;
  canvas.height = height;
  const random = createRandom(11);
  const size = Math.min(width, height);
  for (let count = 0; count < SPLASHES; count++) {
    const angle = ((count + random()) / SPLASHES) * Math.PI * 2;
    // Follows the edge of the screen, so the corners get as much as the sides.
    const stretch = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
    const x = width / 2 + (Math.cos(angle) * stretch * width) / 2;
    const y = height / 2 + (Math.sin(angle) * stretch * height) / 2;
    const splash = { x, y, angle, radius: size * (0.02 + random() ** 2 * 0.075) };
    const colour = palette.blood.person;
    pen.globalAlpha = 0.6 + random() * 0.3;
    paintSplash(pen, random, css(brighten(colour, 0.45)), splash);
    paintSplash(pen, random, css(brighten(colour, 0.7)), {
      ...splash,
      radius: splash.radius * 0.8,
    });
    paintSpray(pen, random, css(brighten(colour, 0.6)), splash);
  }
}

/** A wet, smooth-edged shape, with a few thin fingers where it has run outwards. */
function paintSplash(
  pen: CanvasRenderingContext2D,
  random: Random,
  colour: string,
  { x, y, radius }: Splash,
): void {
  const edge = Array.from({ length: POINTS }, (_, point) => {
    const angle = (point / POINTS) * Math.PI * 2;
    const reach = radius * (random() < 0.2 ? 1.25 + random() * 0.6 : 0.8 + random() * 0.2);
    return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach] as const;
  });
  const after = (point: number): readonly [number, number] => edge[point % POINTS] ?? [x, y];
  const between = (point: number): [number, number] => {
    const [[fromX, fromY], [toX, toY]] = [after(point), after(point + 1)];
    return [(fromX + toX) / 2, (fromY + toY) / 2];
  };
  pen.fillStyle = colour;
  pen.beginPath();
  pen.moveTo(...between(0));
  // Curving from halfway point to halfway point leaves no corners.
  for (let point = 1; point <= POINTS; point++) {
    pen.quadraticCurveTo(...after(point), ...between(point));
  }
  pen.fill();
}

/** Drops thrown inwards. The further they went, the smaller they are. */
function paintSpray(
  pen: CanvasRenderingContext2D,
  random: Random,
  colour: string,
  { x, y, radius, angle }: Splash,
): void {
  for (let drop = 0; drop < 9; drop++) {
    const direction = angle + Math.PI + (random() - 0.5) * 1.5;
    const reach = 1.2 + random() * 1.8;
    const size = (radius * 0.16 * (0.4 + random())) / reach;
    const dropX = x + Math.cos(direction) * radius * reach;
    const dropY = y + Math.sin(direction) * radius * reach;
    fillOval(pen, colour, dropX, dropY, size);
  }
}
