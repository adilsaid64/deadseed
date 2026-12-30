import {
  type Area,
  BuildingKind,
  type PlayerInput,
  type Point,
  type TileGrid,
  tuning,
} from "@deadseed/shared";
import { Survivor } from "./Survivor.ts";
import { survival } from "./tuning.ts";
import type { Base } from "./world/Bases.ts";

/** Things the game's tests share. */

export const still: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aim: 0,
  dash: false,
  use: false,
  repair: false,
  slot: 0,
  pickUp: false,
  drop: false,
};

/** The middle of the map, which is always clear. */
export function townSquare({ size }: TileGrid): Point {
  const middle = (size / 2) * tuning.world.tileSize;
  return { x: middle, y: middle };
}

/** Not a real one, for those whose base doesn't matter. */
const NOWHERE: Area = { x: -1, y: -1, width: 0, height: 0 };
const noBase: Base = {
  index: 99,
  building: { ...NOWHERE, kind: BuildingKind.Hospital },
  places: [],
};

interface Details {
  readonly base?: Base;
  readonly onDeath?: () => void;
}

/** They have been there long enough to be hurt. */
export function personAt(
  x: number,
  y: number,
  { base = noBase, onDeath = () => {} }: Details = {},
): Survivor {
  const person = new Survivor({ x, y, squad: 0, base, onDeath });
  for (let tick = 0; tick < survival.safeTicksAfterArriving; tick++) person.countTick();
  return person;
}
