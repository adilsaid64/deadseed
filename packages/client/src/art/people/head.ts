import { fillOval } from "../canvas.ts";
import { brighten, css } from "../colour.ts";
import type { Look } from "./look.ts";

/** Small enough to leave the coat showing, since that is how people are recognised. */
const SIZE = 0.72;

export function drawHead(pen: CanvasRenderingContext2D, look: Look): void {
  pen.save();
  pen.scale(SIZE, SIZE);
  drawHeadAtFullSize(pen, look);
  pen.restore();
}

function drawHeadAtFullSize(pen: CanvasRenderingContext2D, look: Look): void {
  const hat = css(look.hat);
  const hatDark = css(brighten(look.hat, 0.72));
  const hatLight = css(brighten(look.hat, 1.25));
  const hair = css(look.hair);
  const hairLight = css(brighten(look.hair, 1.35));
  const face = (): void => fillOval(pen, css(look.skin), 2, 0, 8);

  switch (look.head) {
    case "cap":
    case "backwards cap":
      face();
      if (look.head === "backwards cap") fillOval(pen, hair, 1, 0, 7.6);
      fillOval(pen, hat, 0, 0, 8);
      fillOval(pen, hatLight, -2, -2, 3.5);
      pen.fillStyle = hatDark;
      pen.fillRect(look.head === "cap" ? 5 : -11, -5, 5, 10);
      return;
    case "beanie":
      face();
      fillOval(pen, hatDark, -0.5, 0, 8.2);
      fillOval(pen, hat, -1.5, 0, 6.8);
      fillOval(pen, hatLight, -2, 0, 2.6);
      return;
    case "hood":
      fillOval(pen, css(brighten(look.coat, 0.7)), -1.5, 0, 10, 9.5);
      face();
      fillOval(pen, css(brighten(look.coat, 0.95)), -2, 0, 8.6, 8.8);
      return;
    case "wide hat":
      fillOval(pen, hatDark, 0, 0, 12, 11.5);
      fillOval(pen, hat, -0.5, -0.5, 11, 10.5);
      fillOval(pen, hatDark, -0.5, 0, 6.8);
      fillOval(pen, hatLight, -1, -0.5, 5.2);
      return;
    case "helmet":
      face();
      fillOval(pen, hatDark, 0, 0, 9);
      fillOval(pen, hat, -0.5, -0.5, 8);
      pen.fillStyle = hatLight;
      pen.fillRect(-8, -1.2, 15, 2.4);
      return;
    case "ponytail":
      fillOval(pen, hair, -11, 1, 5.5, 2.8);
      face();
      fillOval(pen, hair, -0.8, 0, 7.8);
      fillOval(pen, hairLight, -2, -2, 3.4);
      return;
    case "long hair":
      fillOval(pen, hair, -4.5, 0, 8, 9.6);
      face();
      fillOval(pen, hair, -1, 0, 8, 8.4);
      pen.fillStyle = hairLight;
      pen.fillRect(-7, -0.6, 12, 1.4);
      return;
    case "short hair":
      face();
      fillOval(pen, hair, -0.8, 0, 7.4);
      fillOval(pen, hairLight, -2, -2, 3);
      return;
    case "bald":
      face();
      fillOval(pen, css(look.skin), 0, 0, 8);
      fillOval(pen, css(brighten(look.skin, 1.14)), -1, -2.5, 3);
  }
}
