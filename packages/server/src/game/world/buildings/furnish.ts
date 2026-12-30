import {
  type Area,
  type Building,
  contains,
  type Furniture,
  pickFrom,
  type Random,
  Tile,
  type TileGrid,
} from "@deadseed/shared";
import { blocksWalking, isAllConnected } from "../distances.ts";
import { fill, getTile, tilesIn } from "../grid.ts";
import { biggestFirst } from "./construct.ts";
import { attemptsFor, placesNearMiddle } from "./places.ts";
import { plans } from "./plans.ts";
import { type RoomKind, rooms, type Side, type Step } from "./rooms.ts";

const OPPOSITE: Readonly<Record<Side, Side>> = {
  top: "bottom",
  right: "left",
  bottom: "top",
  left: "right",
};

/** Decides what each room of a building is for, and fills them. */
export function furnish(
  grid: TileGrid,
  { kind }: Building,
  floors: readonly Area[],
  random: Random,
): Furniture[] {
  const { mustHave, mayHave } = plans[kind];
  return biggestFirst(floors).flatMap((floor, index) =>
    fillRoom(grid, floor, mustHave[index] ?? pickFrom(mayHave, random()), random),
  );
}

function fillRoom(grid: TileGrid, floor: Area, kind: RoomKind, random: Random): Furniture[] {
  const [mainStep, ...otherSteps] = flipped(pickFrom<Arrangement>(rooms[kind], random()), random);
  const main = follow(grid, floor, mainStep, random);
  // The first step is what the room is for, so at least one has to go somewhere.
  if (main.length === 0) {
    main.push(...place(grid, floor, placesNearMiddle(floor, mainStep.kind, random), 1));
  }
  return [...main, ...otherSteps.flatMap((step) => follow(grid, floor, step, random))];
}

type Arrangement = readonly [Step, ...Step[]];

/** The same arrangement, but perhaps with its left and right, or top and bottom, swapped. */
function flipped([main, ...others]: Arrangement, random: Random): Arrangement {
  const isFlippedAcross = random() < 0.5;
  const isFlippedDown = random() < 0.5;
  const flipSide = (side: Side): Side => {
    const isFlipped = side === "left" || side === "right" ? isFlippedAcross : isFlippedDown;
    return isFlipped ? OPPOSITE[side] : side;
  };
  const flip = (step: Step): Step =>
    step.put === "against" ? { ...step, sides: step.sides.map(flipSide) } : step;
  return [flip(main), ...others.map(flip)];
}

function follow(grid: TileGrid, floor: Area, step: Step, random: Random): Furniture[] {
  return attemptsFor(step, floor, random).flatMap(({ places, most }) =>
    place(grid, floor, places, most),
  );
}

/** Puts something in each place that has room for it. Returns what was put down. */
function place(
  grid: TileGrid,
  floor: Area,
  places: Iterable<Furniture>,
  most: number,
): Furniture[] {
  const placed: Furniture[] = [];
  for (const piece of places) {
    if (!isFree(grid, floor, piece)) continue;
    fill(grid, piece, Tile.Furniture);
    if (!isStillWalkable(grid, floor)) {
      fill(grid, piece, Tile.Floor);
      continue;
    }
    placed.push(piece);
    if (placed.length === most) break;
  }
  return placed;
}

/** Only bare floor, and never right in front of a way in. */
function isFree(grid: TileGrid, floor: Area, piece: Area): boolean {
  const isWayIn = (x: number, y: number): boolean =>
    !contains(floor, x, y) && getTile(grid, x, y) !== Tile.Wall;
  for (const [x, y] of tilesIn(piece)) {
    if (!contains(floor, x, y) || getTile(grid, x, y) !== Tile.Floor) return false;
    if (isWayIn(x - 1, y) || isWayIn(x + 1, y) || isWayIn(x, y - 1) || isWayIn(x, y + 1)) {
      return false;
    }
  }
  return true;
}

/** Whether you could still walk from any bare part of the floor to any other. */
function isStillWalkable(grid: TileGrid, floor: Area): boolean {
  const bare = new Set<number>();
  for (const [x, y] of tilesIn(floor)) {
    if (!blocksWalking(getTile(grid, x, y))) bare.add(y * grid.size + x);
  }
  return isAllConnected(grid, bare);
}
