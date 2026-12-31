import { pickFrom, type Random } from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { fillOval } from "../canvas.ts";
import { brighten, css, type Rgb } from "../colour.ts";

const { neon, street } = palette;
/** They fill a whole tile and a little more, as you can't see past any part of them. */
const WIDTH = 44;
const HALF = WIDTH / 2;
/** How much of the front shows below the top, like the walls of a building. */
const FRONT = 17;

/** Draws something around 0, 0. */
export type DrawThing = (pen: CanvasRenderingContext2D, random: Random) => void;

/** Taller than a person. These stand in a city where the trees would be anywhere else. */
export const STREET_THINGS = {
  /** Ridged steel. */
  container: (pen, random) => {
    const paint = brighten(pickFrom<Rgb>(street.containers, random()), 0.8 + random() * 0.35);
    block(pen, paint);
    pen.fillStyle = css(brighten(paint, 0.8));
    for (let x = -HALF + 5; x < HALF - 3; x += 7) pen.fillRect(x, -HALF + 4, 3, WIDTH - 6);
  },
  /** Its lights still work, so the front is the brightest thing on the street. */
  vending: (pen, random) => {
    block(pen, street.metal);
    const light = pickFrom<Rgb>(neon.others, random());
    pen.fillStyle = css(brighten(light, 0.75));
    pen.fillRect(-HALF + 4, HALF - FRONT + 2, WIDTH - 8, FRONT - 5);
    for (let x = -HALF + 7; x < HALF - 13; x += 7) {
      pen.fillStyle = css(brighten(light, random() < 0.5 ? 0.35 : 1.3));
      pen.fillRect(x, HALF - FRONT + 4, 4, 8);
    }
    pen.fillStyle = css(street.metal);
    pen.fillRect(HALF - 11, HALF - FRONT + 4, 5, 6);
  },
  /** A stall with a striped awning. */
  kiosk: (pen, random) => {
    const cloth = pickFrom<Rgb>(street.containers, random());
    block(pen, cloth);
    pen.fillStyle = css(street.litter);
    for (let x = -HALF + 6; x < HALF - 4; x += 12) pen.fillRect(x, -HALF + 2, 6, WIDTH - FRONT + 2);
  },
  /** Blows out the heat from the buildings. */
  cooler: (pen, random) => {
    block(pen, brighten(street.concrete, 0.7));
    const turn = random() * Math.PI;
    const y = -FRONT / 2;
    fillOval(pen, css(street.metal), 0, y, 11);
    pen.strokeStyle = css(street.concrete);
    pen.lineWidth = 2.5;
    for (let blade = 0; blade < 3; blade++) {
      const angle = turn + (blade / 3) * Math.PI;
      const [across, down] = [Math.cos(angle) * 9, Math.sin(angle) * 9];
      pen.beginPath();
      pen.moveTo(-across, y - down);
      pen.lineTo(across, y + down);
      pen.stroke();
    }
  },
} as const satisfies Readonly<Record<string, DrawThing>>;

/** A solid box, lit from the top left. */
function block(pen: CanvasRenderingContext2D, colour: Rgb): void {
  pen.fillStyle = palette.shadow;
  pen.fillRect(-HALF + 8, -HALF + 8, WIDTH, WIDTH);
  pen.fillStyle = css(colour);
  pen.fillRect(-HALF, -HALF, WIDTH, WIDTH);
  pen.fillStyle = css(brighten(colour, 0.55));
  pen.fillRect(-HALF, HALF - FRONT, WIDTH, FRONT);
  pen.fillStyle = css(brighten(colour, 1.45));
  pen.fillRect(-HALF, -HALF, WIDTH, 3);
  pen.fillRect(-HALF, -HALF, 3, WIDTH - FRONT);
}
