import { HORDE, NOBODY } from "@deadseed/shared";
import { palette } from "../palette.ts";
import type { Rgb } from "./colour.ts";

const { horde, nobody, yours, others } = palette.squads;

/** The colour that someone sees a squad in. Theirs always looks the same to them. */
export function squadColour(squad: number, viewerSquad: number): Rgb {
  if (squad === NOBODY) return nobody;
  if (squad === HORDE) return horde;
  if (squad === viewerSquad) return yours;
  const which = squad < viewerSquad ? squad : squad - 1;
  const colour = others[which];
  if (!colour) throw new Error(`There is no colour for squad ${squad}`);
  return colour;
}
