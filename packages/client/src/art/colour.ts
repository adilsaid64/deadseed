import { type GameMap, pointNoise } from "@deadseed/shared";
import { type BiomeColours, biomeColours } from "../palette.ts";
import { Seed } from "./seeds.ts";

export type Rgb = readonly [red: number, green: number, blue: number];

export function css([red, green, blue]: Rgb): string {
  return `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
}

/** The way Phaser wants its colours. */
export function hex([red, green, blue]: Rgb): number {
  return (red << 16) | (green << 8) | blue;
}

/** 0 gives the first colour, 1 gives the second. */
export function mix(from: Rgb, to: Rgb, share: number): Rgb {
  const part = (index: 0 | 1 | 2): number => from[index] + (to[index] - from[index]) * share;
  return [part(0), part(1), part(2)];
}

export function brighten([red, green, blue]: Rgb, amount: number): Rgb {
  const part = (value: number): number => Math.min(255, value * amount);
  return [part(red), part(green), part(blue)];
}

/** The palette's colours, nudged so that no two worlds of the same kind look quite alike. */
export function coloursOf(map: GameMap): BiomeColours {
  const base = biomeColours[map.biome];
  const vary = (which: number): number =>
    pointNoise(which, 0, map.artSeed + Seed.WorldColour) * 2 - 1;
  const warmth = vary(1) * 0.09;
  const strength = 1 + vary(2) * 0.18;
  const nudge = (colour: Rgb): Rgb => {
    const [red, green, blue] = colour;
    const grey = (red + green + blue) / 3;
    const strengthen = (value: number): number => grey + (value - grey) * strength;
    return [strengthen(red) * (1 + warmth), strengthen(green), strengthen(blue) * (1 - warmth)];
  };
  const [dark, middle, light] = base.leaves;
  return {
    grass: nudge(base.grass),
    dryGrass: nudge(base.dryGrass),
    lushGrass: nudge(base.lushGrass),
    road: nudge(base.road),
    water: nudge(base.water),
    shore: nudge(base.shore),
    leaves: [nudge(dark), nudge(middle), nudge(light)],
    flowers: base.flowers,
    glints: base.glints,
  };
}
