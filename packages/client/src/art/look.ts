import { createRandom, hashText } from "@deadseed/shared";
import { palette } from "../palette.ts";
import { PATTERNS, type Pattern } from "./coat.ts";
import type { Rgb } from "./colour.ts";

const HEADS = [
  "cap",
  "backwards cap",
  "beanie",
  "hood",
  "wide hat",
  "helmet",
  "short hair",
  "long hair",
  "ponytail",
  "bald",
] as const;
const STRAPS = ["none", "one", "two", "crossed"] as const;
const BAGS = ["backpack", "satchel", "bedroll", "none"] as const;

/** Everything that makes one person look different. None of it changes how they play. */
export interface Look {
  readonly head: (typeof HEADS)[number];
  readonly bag: (typeof BAGS)[number];
  readonly skin: Rgb;
  readonly hair: Rgb;
  readonly hat: Rgb;
  readonly bagColour: Rgb;
  readonly scarf: Rgb | undefined;
  readonly hasGloves: boolean;
  readonly isPatched: boolean;
  readonly coat: Rgb;
  readonly pattern: Pattern;
  readonly patternSeed: number;
  readonly straps: (typeof STRAPS)[number];
}

/** The same person looks the same on every screen, because this only uses what everyone knows. */
export function lookOf(sessionId: string, coat: number, artSeed: number): Look {
  const random = createRandom(hashText(`${artSeed}/${sessionId}`));
  const choose = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
  return {
    head: choose(HEADS),
    bag: choose(BAGS),
    skin: choose(palette.person.skin),
    hair: choose(palette.person.hair),
    hat: choose(palette.person.cloth),
    bagColour: choose(palette.person.cloth),
    scarf: random() < 0.4 ? choose(palette.person.cloth) : undefined,
    hasGloves: random() < 0.4,
    isPatched: random() < 0.35,
    coat: coatColour(coat),
    pattern: choose(PATTERNS),
    patternSeed: Math.floor(random() * 2 ** 32),
    straps: choose(STRAPS),
  };
}

export function coatColour(coat: number): Rgb {
  const colour = palette.person.coats[coat];
  if (!colour) throw new Error(`There is no coat ${coat}`);
  return colour;
}
