import {
  type Building,
  BuildingKind,
  type GameMap,
  pickFrom,
  pointNoise,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import { palette } from "../../palette.ts";
import { brighten, css, type Rgb } from "../colour.ts";
import { Seed } from "../seeds.ts";
import { forEachTile } from "./forEachTile.ts";

const { tileSize } = tuning.world;

type WallKind = keyof typeof palette.walls;
type FloorKind = keyof typeof palette.floors;

export interface BuildingStyle {
  readonly wall: WallKind;
  readonly floor: FloorKind;
  /** Only some kinds of building have them. */
  readonly rug: Rgb | undefined;
  /** Some buildings are a little darker or lighter than others. */
  readonly brightness: number;
}

interface BuildingLook {
  readonly walls: readonly WallKind[];
  readonly floors: readonly FloorKind[];
  readonly hasRugs?: boolean;
}

/** What each kind can be made of. Landmarks have walls nothing else uses, so you know them. */
const LOOKS: Readonly<Record<BuildingKind, BuildingLook>> = {
  [BuildingKind.Hospital]: { walls: ["clinic"], floors: ["lino"] },
  [BuildingKind.Armoury]: { walls: ["steel"], floors: ["concrete"] },
  [BuildingKind.Garage]: { walls: ["painted"], floors: ["concrete"] },
  [BuildingKind.RadioTower]: { walls: ["panel"], floors: ["concrete", "tiles"] },
  [BuildingKind.House]: {
    walls: ["brick", "timber", "plaster"],
    floors: ["planks", "tiles"],
    hasRugs: true,
  },
  [BuildingKind.Shop]: { walls: ["plaster", "brick"], floors: ["tiles"] },
  [BuildingKind.Warehouse]: { walls: ["stone"], floors: ["concrete"] },
};

/** Gives each building its own style. Holds one entry for each tile. */
export function styleBuildings(map: GameMap): (BuildingStyle | undefined)[] {
  const styles: (BuildingStyle | undefined)[] = new Array(map.tiles.length).fill(undefined);
  for (const building of map.buildings) {
    const style = makeStyle(map, building);
    for (let y = building.y; y < building.y + building.height; y++) {
      const row = y * map.size;
      styles.fill(style, row + building.x, row + building.x + building.width);
    }
  }
  return styles;
}

export function isBuilding(tile: Tile): boolean {
  return tile === Tile.Floor || tile === Tile.Wall || tile === Tile.Furniture;
}

function makeStyle({ artSeed, size }: GameMap, { kind, x, y }: Building): BuildingStyle {
  const random = (which: number): number =>
    pointNoise(y * size + x, which, artSeed + Seed.Building);
  const { walls, floors, hasRugs } = LOOKS[kind];
  return {
    wall: pickFrom(walls, random(1)),
    floor: pickFrom(floors, random(2)),
    rug: hasRugs ? pickFrom<Rgb>(palette.rug, random(3)) : undefined,
    brightness: 0.9 + random(4) * 0.2,
  };
}

/** The colour of one small square of floor. */
export function floorColour(style: BuildingStyle, x: number, y: number, perTile: number): Rgb {
  const base = brighten(palette.floors[style.floor], style.brightness);
  switch (style.floor) {
    case "tiles":
      return x % perTile === 0 || y % perTile === 0 ? brighten(base, 0.86) : base;
    case "planks": {
      const plank = Math.floor(y / 2);
      const isGap = (x + plank * 7) % 13 === 0;
      return brighten(base, isGap ? 0.78 : 0.9 + pointNoise(plank, 0, 5) * 0.2);
    }
    case "lino":
      return brighten(base, (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0 ? 0.93 : 1.03);
    case "concrete":
      return brighten(base, 0.96 + pointNoise(x >> 2, y >> 2, 9) * 0.08);
  }
}

/** Rugs and rubble, so rooms don't all look empty in the same way. */
export function paintFurnishings(
  pen: CanvasRenderingContext2D,
  map: GameMap,
  styles: readonly (BuildingStyle | undefined)[],
): void {
  forEachTile(map, ({ tile, x, y, left, top }) => {
    if (tile !== Tile.Floor) return;
    const style = styles[y * map.size + x];
    if (!style) return;
    const roll = pointNoise(x, y, map.artSeed + Seed.Furnishing);
    const isOpen = [0, 1].every((down) =>
      [0, 1, 2].every((across) => tileAt(map, x + across, y + down) === Tile.Floor),
    );
    if (roll > 0.95 && isOpen && style.rug) paintRug(pen, style.rug, left + 8, top + 6);
    else if (roll < 0.1) paintRubble(pen, map, style, x, y);
  });
}

/** Light comes from the top left, so shadows fall to the bottom right. */
export function paintWalls(
  pen: CanvasRenderingContext2D,
  map: GameMap,
  styles: readonly (BuildingStyle | undefined)[],
): void {
  pen.fillStyle = palette.shadow;
  forEachTile(map, ({ tile, left, top }) => {
    if (tile === Tile.Wall) pen.fillRect(left + 12, top + 12, tileSize, tileSize);
  });

  const isWall = (x: number, y: number): boolean => tileAt(map, x, y) === Tile.Wall;
  forEachTile(map, ({ tile, x, y, left, top }) => {
    if (tile !== Tile.Wall) return;
    const style = styles[y * map.size + x];
    if (!style) return;
    const colours = palette.walls[style.wall];
    const wear = pointNoise(x, y, map.artSeed + Seed.WallShade);
    const shade = (colour: Rgb): string =>
      css(brighten(colour, style.brightness * (0.95 + wear * 0.1)));

    pen.fillStyle = shade(colours.top);
    pen.fillRect(left, top, tileSize, tileSize);
    paintWear(pen, map, x, y, shade(colours.edge), shade(colours.face));
    const showsFace = !isWall(x, y + 1);
    if (showsFace) {
      pen.fillStyle = shade(colours.face);
      pen.fillRect(left, top + 26, tileSize, 14);
      pen.fillStyle = shade(colours.line);
      paintFace(pen, style.wall, left, top + 26, wear);
    }
    pen.fillStyle = shade(colours.edge);
    if (!isWall(x, y - 1)) pen.fillRect(left, top, tileSize, 4);
    if (!isWall(x - 1, y)) pen.fillRect(left, top, 4, showsFace ? 26 : tileSize);
  });
}

function paintFace(
  pen: CanvasRenderingContext2D,
  kind: WallKind,
  left: number,
  top: number,
  wear: number,
): void {
  switch (kind) {
    case "brick":
      pen.fillRect(left, top + 6, tileSize, 2);
      pen.fillRect(left + (wear > 0.5 ? 10 : 24), top, 2, 6);
      pen.fillRect(left + (wear > 0.5 ? 28 : 12), top + 8, 2, 6);
      return;
    case "timber":
      for (let x = 7; x < tileSize; x += 8) pen.fillRect(left + x, top, 2, 14);
      return;
    case "stone":
      pen.fillRect(left, top + 5 + Math.round(wear * 3), tileSize, 2);
      pen.fillRect(left + 8 + Math.round(wear * 20), top, 2, 14);
      return;
    case "plaster":
      pen.fillRect(left, top + 11, tileSize, 3);
      if (wear > 0.7) pen.fillRect(left + 14, top + 3, 9, 5);
      return;
    case "clinic":
      pen.fillRect(left, top + 5, tileSize, 3);
      return;
    case "steel":
      for (const x of [4, 34]) {
        for (const y of [3, 9]) pen.fillRect(left + x, top + y, 2, 2);
      }
      return;
    case "painted":
      pen.fillRect(left, top + 8, tileSize, 6);
      return;
    case "panel":
      pen.fillRect(left, top + 6, tileSize, 1);
      pen.fillRect(left + 19, top, 2, 14);
  }
}

/** A few chips and cracks along the top. */
function paintWear(
  pen: CanvasRenderingContext2D,
  map: GameMap,
  x: number,
  y: number,
  light: string,
  dark: string,
): void {
  for (let mark = 0; mark < 3; mark++) {
    const random = (which: number): number =>
      pointNoise(x * 8 + mark, y * 8 + which, map.artSeed + Seed.WallWear);
    if (random(0) > 0.55) continue;
    pen.globalAlpha = 0.35;
    pen.fillStyle = random(1) > 0.5 ? light : dark;
    pen.fillRect(
      x * tileSize + 5 + Math.floor(random(2) * 26),
      y * tileSize + 5 + Math.floor(random(3) * 16),
      3 + Math.floor(random(4) * 7),
      2 + Math.floor(random(5) * 3),
    );
    pen.globalAlpha = 1;
  }
}

function paintRug(pen: CanvasRenderingContext2D, colour: Rgb, left: number, top: number): void {
  pen.fillStyle = css(brighten(colour, 0.7));
  pen.fillRect(left, top, 100, 64);
  pen.fillStyle = css(colour);
  pen.fillRect(left + 5, top + 5, 90, 54);
  pen.fillStyle = css(brighten(colour, 1.3));
  pen.fillRect(left + 12, top + 12, 76, 3);
  pen.fillRect(left + 12, top + 49, 76, 3);
}

function paintRubble(
  pen: CanvasRenderingContext2D,
  map: GameMap,
  style: BuildingStyle,
  x: number,
  y: number,
): void {
  const colours = palette.walls[style.wall];
  for (let piece = 0; piece < 6; piece++) {
    const random = (which: number): number =>
      pointNoise(x * 8 + piece, y * 8 + which, map.artSeed + Seed.Rubble);
    const left = x * tileSize + random(0) * 32;
    const top = y * tileSize + random(1) * 32;
    const width = 3 + random(2) * 5;
    pen.fillStyle = palette.shadow;
    pen.fillRect(left + 2, top + 2, width, width * 0.8);
    pen.fillStyle = css(random(3) > 0.5 ? colours.top : colours.face);
    pen.fillRect(left, top, width, width * 0.8);
  }
}
