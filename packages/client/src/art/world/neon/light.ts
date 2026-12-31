import { type Building, BuildingKind, type GameMap, pickFrom, pointNoise } from "@deadseed/shared";
import { palette } from "../../../palette.ts";
import type { Rgb } from "../../colour.ts";
import { Seed } from "../../seeds.ts";

const { neon } = palette;

/** In world pixels. Kept short, so that it never looks as if the street is lit. */
export const GLOW = 14;

/** Which light each kind of building has, if it is always the same. */
const COLOURS: Readonly<Partial<Record<BuildingKind, Rgb>>> = {
  [BuildingKind.Hospital]: neon.hospital,
  [BuildingKind.Armoury]: neon.armoury,
  [BuildingKind.Garage]: neon.garage,
  [BuildingKind.RadioTower]: neon.radio,
};

/** The colour of a building's tubes and signs. */
export function lightOf(map: GameMap, { kind, x, y }: Building): Rgb {
  return (
    COLOURS[kind] ?? pickFrom<Rgb>(neon.others, pointNoise(x, y, map.artSeed + Seed.NeonColour))
  );
}
