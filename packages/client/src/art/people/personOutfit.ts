import type { Outfit } from "../characters/Outfit.ts";
import { drawBody, drawOutstretchedArm } from "./body.ts";
import { drawCoat } from "./coat.ts";
import { drawHead } from "./head.ts";
import type { Look } from "./look.ts";

export function personOutfit(id: string, look: Look): Outfit {
  return {
    key: `person/${id}`,
    isShared: false,
    size: 1,
    drawBody: (pen) => drawBody(pen, look),
    drawTorso: (pen) => drawCoat(pen, look.coat, look.pattern, look.patternSeed),
    drawArm: (pen) => drawOutstretchedArm(pen, look),
    drawHead: (pen) => drawHead(pen, look),
  };
}
