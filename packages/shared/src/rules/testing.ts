import { Condition, Gun } from "../kinds.ts";
import { Tile, type TileGrid } from "../world/tiles.ts";
import type { PlayerBody, PlayerInput } from "./player.ts";

/** Things the rules' tests share. */

export const still: PlayerInput = { moveX: 0, moveY: 0, aim: 0, dash: false, shoot: false };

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
    gun: Gun.Pistol,
    shots: 0,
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
