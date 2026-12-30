import { Condition, Item } from "../kinds.ts";
import type { Area } from "../world/map.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import type { AmmoGained } from "./ammo.ts";
import type { Gun } from "./items.ts";
import type { Carried, PlayerBody, PlayerInput } from "./player.ts";
import { takeTurn } from "./turn.ts";

/** Things the rules' tests share. */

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

export const noAmmo: AmmoGained = { lightGained: 0, heavyGained: 0, shellsGained: 0 };
const justAPistol: Carried = { bag: [Item.Pistol], ...noAmmo };

/** One turn for someone who carries what everyone starts with. */
export function act(
  body: PlayerBody,
  input: PlayerInput,
  map: TileGrid,
  carried: Carried = justAPistol,
  openDoors?: readonly Area[],
): Gun | undefined {
  return takeTurn(body, input, map, carried, openDoors);
}

export function openField(): TileGrid {
  return { size: 40, tiles: new Uint8Array(40 * 40) };
}

export function bodyAt(x: number, y: number): PlayerBody {
  return {
    x,
    y,
    aim: 0,
    headingX: 1,
    headingY: 0,
    dashTicksLeft: 0,
    dashCooldownTicks: 0,
    shotCooldownTicks: 0,
    slot: 0,
    holding: Item.Pistol,
    shots: 0,
    lightFired: 0,
    heavyFired: 0,
    shellsFired: 0,
    condition: Condition.Up,
  };
}

/** Water from x = 480 onwards, or for as many tiles as asked. */
export function lakeside(width = 28): TileGrid {
  const map = openField();
  for (let y = 0; y < map.size; y++) {
    for (let x = 12; x < 12 + width; x++) map.tiles[y * map.size + x] = Tile.Water;
  }
  return map;
}
