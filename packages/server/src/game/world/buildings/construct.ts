import {
  type Area,
  type Building,
  contains,
  isLandmark,
  pickFrom,
  type Random,
  Tile,
  type TileGrid,
} from "@deadseed/shared";
import { between } from "../../random.ts";
import { fill, getTile, grown, setTile, tilesIn } from "../grid.ts";
import { type Plan, plans } from "./plans.ts";

interface Constructed {
  /** The floor of each. */
  readonly rooms: readonly Area[];
  readonly doors: readonly Area[];
}

/** Along its shorter side. */
const SMALLEST_ROOM = 3;
const INNER_DOOR_WIDTH = 2;
/** The least of the building that can be missing at a corner, walls included. */
const SMALLEST_CORNER = { width: SMALLEST_ROOM + 1, height: 3 };

/**
 * Puts up the walls of a building, and splits it into rooms with ways between them. Bases are sound,
 * with doors that shut. Anywhere else has a gap instead, and more wherever a road crosses its walls.
 */
export function construct(grid: TileGrid, building: Building, random: Random): Constructed {
  const plan = plans[building.kind];
  const corner = random() < plan.cornerless ? pickCorner(building, random) : undefined;
  const doorways = pickDoorways(building, corner, plan, random);
  raiseOuterWalls(grid, building, corner, plan, random);
  const isBase = isLandmark(building.kind);
  for (const doorway of doorways) fill(grid, doorway, isBase ? Tile.Door : Tile.Floor);
  if (plan.isPaved) pave(grid, building);

  const rooms = corner ? joinWing(grid, building, corner, random) : [grown(building, -1)];
  const wanted = between(plan.rooms, random);
  while (rooms.length < wanted) {
    const [biggest] = biggestFirst(rooms.filter(canSplit));
    if (!biggest) break;
    rooms.splice(rooms.indexOf(biggest), 1, ...split(grid, biggest, random));
  }
  return { rooms, doors: isBase ? doorways : [] };
}

export function biggestFirst(rooms: readonly Area[]): Area[] {
  return [...rooms].sort((a, b) => b.width * b.height - a.width * a.height);
}

/** Less than half of each side, because roads lead to the middle. */
function pickCorner(building: Building, random: Random): Area | undefined {
  const most = {
    width: Math.floor(building.width / 2) - 2,
    height: Math.floor(building.height / 2) - 2,
  };
  if (most.width < SMALLEST_CORNER.width || most.height < SMALLEST_CORNER.height) return undefined;
  const width = between([SMALLEST_CORNER.width, most.width], random);
  const height = between([SMALLEST_CORNER.height, most.height], random);
  const isRight = random() < 0.5;
  const isBottom = random() < 0.5;
  return {
    x: building.x + (isRight ? building.width - width : 0),
    y: building.y + (isBottom ? building.height - height : 0),
    width,
    height,
  };
}

function raiseOuterWalls(
  grid: TileGrid,
  building: Building,
  corner: Area | undefined,
  { ruined }: Plan,
  random: Random,
): void {
  const isInside = (x: number, y: number): boolean =>
    contains(building, x, y) && !(corner && contains(corner, x, y));
  const isEdge = (x: number, y: number): boolean =>
    [...tilesIn({ x: x - 1, y: y - 1, width: 3, height: 3 })].some(
      ([nearX, nearY]) => !isInside(nearX, nearY),
    );
  // Corners that point inwards don't, so a gap in one would lead nowhere.
  const facesOutside = (x: number, y: number): boolean =>
    !isInside(x - 1, y) || !isInside(x + 1, y) || !isInside(x, y - 1) || !isInside(x, y + 1);
  const isSound = isLandmark(building.kind);
  for (const [x, y] of tilesIn(building)) {
    if (!isInside(x, y)) continue;
    const isGap = !isSound && (getTile(grid, x, y) === Tile.Road || random() < ruined);
    const isWall = isEdge(x, y) && !(isGap && facesOutside(x, y));
    setTile(grid, x, y, isWall ? Tile.Wall : Tile.Floor);
  }
}

/** One for most buildings. Bases have two, on different sides, so there is always another way out. */
function pickDoorways(
  building: Building,
  corner: Area | undefined,
  { doorWidth }: Plan,
  random: Random,
): Area[] {
  const possible = allDoorways(building, doorWidth).filter(
    (door) => !corner || ![...tilesIn(door)].some(([x, y]) => contains(corner, x, y)),
  );
  const first = pickFrom(possible, random());
  if (!isLandmark(building.kind)) return [first];
  const elsewhere = possible.filter((door) => sideOf(building, door) !== sideOf(building, first));
  return [first, pickFrom(elsewhere, random())];
}

function sideOf(building: Area, { x, y, width, height }: Area): string {
  if (width > height) return y === building.y ? "top" : "bottom";
  return x === building.x ? "left" : "right";
}

/** Everywhere a door could go, without touching the end of a wall. */
function allDoorways({ x, y, width, height }: Area, doorWidth: number): Area[] {
  const doors: Area[] = [];
  for (let along = 1; along + doorWidth < width; along++) {
    for (const edge of [y, y + height - 1]) {
      doors.push({ x: x + along, y: edge, width: doorWidth, height: 1 });
    }
  }
  for (let along = 1; along + doorWidth < height; along++) {
    for (const edge of [x, x + width - 1]) {
      doors.push({ x: edge, y: y + along, width: 1, height: doorWidth });
    }
  }
  return doors;
}

/** A building with a corner missing is a main part and a shorter wing, with a wall between. */
function joinWing(grid: TileGrid, building: Building, corner: Area, random: Random): Area[] {
  const inside = grown(building, -1);
  const isRight = corner.x > building.x;
  const isBottom = corner.y > building.y;
  const wingWidth = corner.width - 1;
  const mainWidth = inside.width - wingWidth - 1;
  const wing = {
    x: isRight ? corner.x : inside.x,
    y: isBottom ? inside.y : corner.y + corner.height + 1,
    width: wingWidth,
    height: inside.height - corner.height,
  };
  const wall = { ...wing, x: isRight ? corner.x - 1 : corner.x + corner.width, width: 1 };
  raiseInnerWall(grid, wall, random);
  return [{ ...inside, x: isRight ? inside.x : wall.x + 1, width: mainWidth }, wing];
}

function canSplit({ width, height }: Area): boolean {
  return Math.max(width, height) >= SMALLEST_ROOM * 2 + 1;
}

/** Across its longer side, so rooms don't end up as corridors. */
function split(grid: TileGrid, room: Area, random: Random): [Area, Area] {
  const isWide = room.width >= room.height;
  const length = isWide ? room.width : room.height;
  const first = between([SMALLEST_ROOM, length - SMALLEST_ROOM - 1], random);
  const second = length - first - 1;
  if (isWide) {
    raiseInnerWall(grid, { ...room, x: room.x + first, width: 1 }, random);
    return [
      { ...room, width: first },
      { ...room, x: room.x + first + 1, width: second },
    ];
  }
  raiseInnerWall(grid, { ...room, y: room.y + first, height: 1 }, random);
  return [
    { ...room, height: first },
    { ...room, y: room.y + first + 1, height: second },
  ];
}

function raiseInnerWall(grid: TileGrid, wall: Area, random: Random): void {
  fill(grid, wall, Tile.Wall);
  const room = Math.max(wall.width, wall.height) - INNER_DOOR_WIDTH;
  const along = between([0, room], random);
  const isAcross = wall.width > wall.height;
  const door = isAcross
    ? { ...wall, x: wall.x + along, width: INNER_DOOR_WIDTH }
    : { ...wall, y: wall.y + along, height: INNER_DOOR_WIDTH };
  fill(grid, door, Tile.Floor);
}

function pave(grid: TileGrid, building: Building): void {
  for (const [x, y] of tilesIn(grown(building, 1))) {
    if (getTile(grid, x, y) === Tile.Grass) setTile(grid, x, y, Tile.Road);
  }
}
