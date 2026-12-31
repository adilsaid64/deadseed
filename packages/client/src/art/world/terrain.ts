import type { GameMap, Random, Tile } from "@deadseed/shared";
import type { BiomeColours } from "../../palette.ts";
import type { Rgb } from "../colour.ts";

/** One tile to decorate. */
export interface Place {
  readonly pen: CanvasRenderingContext2D;
  readonly map: GameMap;
  readonly colours: BiomeColours;
  readonly x: number;
  readonly y: number;
  /** Its top left corner, in world pixels. */
  readonly left: number;
  readonly top: number;
  readonly random: Random;
  /** Somewhere on the tile, different each time. */
  readonly spot: () => [x: number, y: number];
}

/** One of the small squares that the ground is made of. */
export interface Square {
  readonly colours: BiomeColours;
  readonly seed: number;
  /** Counted in squares from the corner of the map. */
  readonly x: number;
  readonly y: number;
  readonly perTile: number;
}

/** What the ground outside looks like. */
export interface Terrain {
  /** How ragged the edges of roads and water are. 0 is straight, and 1 is wild. */
  readonly raggedness: number;
  readonly openGround: (square: Square) => Rgb;
  readonly road: (square: Square) => Rgb;
  /**
   * Small things scattered over each kind of tile. They are all low and flat, because you can walk
   * over them and see past them. Anything that could hide someone has to be a tree.
   */
  readonly details: Readonly<Partial<Record<Tile, (place: Place) => void>>>;
}
