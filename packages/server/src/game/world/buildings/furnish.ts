import {
  type Area,
  type Building,
  Facing,
  type Furniture,
  type FurnitureKind,
  pickFrom,
  type Random,
  Tile,
  type TileGrid,
} from "@deadseed/shared";
import { blocksWalking } from "../distances.ts";
import { contains, fill, getTile, tilesIn } from "../grid.ts";
import { sizeOf } from "./construct.ts";
import { plans } from "./plans.ts";
import { furnitureSizes, type RoomKind, rooms, type Side, type Step } from "./rooms.ts";

/** Whatever stands against a wall has its back to it. */
const FACES_AWAY_FROM: Readonly<Record<Side, Facing>> = {
  top: Facing.Down,
  right: Facing.Left,
  bottom: Facing.Up,
  left: Facing.Right,
};
const OPPOSITE: Readonly<Record<Side, Side>> = {
  top: "bottom",
  right: "left",
  bottom: "top",
  left: "right",
};
const FACINGS = Object.values(Facing);
/** Places to try for each thing that can go anywhere. */
const TRIES_EACH = 12;

/** Decides what each room of a building is for, and fills them. */
export function furnish(
  grid: TileGrid,
  { kind }: Building,
  floors: readonly Area[],
  random: Random,
): Furniture[] {
  const { mustHave, mayHave } = plans[kind];
  const biggestFirst = [...floors].sort((a, b) => sizeOf(b) - sizeOf(a));
  return biggestFirst.flatMap((floor, index) =>
    fillRoom(grid, floor, mustHave[index] ?? pickFrom(mayHave, random()), random),
  );
}

/** Never blocks a way in, or cuts off any part of the room. */
function fillRoom(grid: TileGrid, floor: Area, kind: RoomKind, random: Random): Furniture[] {
  const arrangement = pickFrom<readonly Step[]>(rooms[kind], random());
  const isFlippedAcross = random() < 0.5;
  const isFlippedDown = random() < 0.5;
  const flip = (side: Side): Side => {
    const isFlipped = side === "left" || side === "right" ? isFlippedAcross : isFlippedDown;
    return isFlipped ? OPPOSITE[side] : side;
  };

  const furniture: Furniture[] = [];
  const tryPlacing = (piece: Furniture): boolean => {
    if (!isFree(grid, floor, piece)) return false;
    fill(grid, piece, Tile.Furniture);
    if (!isAllConnected(grid, floor)) {
      fill(grid, piece, Tile.Floor);
      return false;
    }
    furniture.push(piece);
    return true;
  };

  for (const [index, step] of arrangement.entries()) {
    switch (step.put) {
      case "against":
        for (const side of step.sides) {
          let left = step.most ?? Infinity;
          for (const piece of placesAlong(floor, flip(side), step.kind, step.gap)) {
            if (left > 0 && tryPlacing(piece)) left--;
          }
        }
        break;
      case "in rows":
        placesInRows(floor, step.kind, random).forEach(tryPlacing);
        break;
      case "in the middle":
        placesNearMiddle(floor, step.kind, random).some(tryPlacing);
        break;
      case "anywhere": {
        let left = step.count;
        for (let tries = left * TRIES_EACH; tries > 0 && left > 0; tries--) {
          const x = floor.x + Math.floor(random() * floor.width);
          const y = floor.y + Math.floor(random() * floor.height);
          if (tryPlacing(turned(step.kind, pickFrom(FACINGS, random()), x, y))) left--;
        }
      }
    }
    // The first is what the room is for, so one has to go somewhere.
    if (index === 0 && furniture.length === 0) {
      placesNearMiddle(floor, step.kind, random).some(tryPlacing);
    }
  }
  return furniture;
}

/** Every place it could stand along a wall, one after another. */
function* placesAlong(
  floor: Area,
  side: Side,
  kind: FurnitureKind,
  gap: number,
): Generator<Furniture> {
  const facing = FACES_AWAY_FROM[side];
  const { width, height } = turned(kind, facing, 0, 0);
  if (side === "top" || side === "bottom") {
    const y = side === "top" ? floor.y : floor.y + floor.height - height;
    for (let along = 0; along + width <= floor.width; along += width + gap) {
      yield turned(kind, facing, floor.x + along, y);
    }
  } else {
    const x = side === "left" ? floor.x : floor.x + floor.width - width;
    for (let along = 0; along + height <= floor.height; along += height + gap) {
      yield turned(kind, facing, x, floor.y + along);
    }
  }
}

/** With space to walk all the way round. */
function placesInRows(floor: Area, kind: FurnitureKind, random: Random): Furniture[] {
  const facing = random() < 0.5 ? Facing.Down : Facing.Right;
  const { width, height } = turned(kind, facing, 0, 0);
  const places: Furniture[] = [];
  for (let y = 1; y + height < floor.height; y += height + 1) {
    for (let x = 1; x + width < floor.width; x += width + 1) {
      places.push(turned(kind, facing, floor.x + x, floor.y + y));
    }
  }
  return places;
}

/** Whichever way round suits it, then anywhere else, starting from the middle. */
function placesNearMiddle(floor: Area, kind: FurnitureKind, random: Random): Furniture[] {
  const facing = random() < 0.5 ? Facing.Down : Facing.Right;
  const places = [facing, facing === Facing.Down ? Facing.Right : Facing.Down].flatMap((way) =>
    [...tilesIn(floor)].map(([x, y]) => turned(kind, way, x, y)),
  );
  const fromMiddle = ({ x, y, width, height }: Area): number =>
    Math.abs(x + width / 2 - floor.x - floor.width / 2) +
    Math.abs(y + height / 2 - floor.y - floor.height / 2);
  return places.sort((a, b) => fromMiddle(a) - fromMiddle(b));
}

function turned(kind: FurnitureKind, facing: Facing, x: number, y: number): Furniture {
  const { wide, deep } = furnitureSizes[kind];
  const isSideways = facing === Facing.Left || facing === Facing.Right;
  return { kind, facing, x, y, width: isSideways ? deep : wide, height: isSideways ? wide : deep };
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
function isAllConnected(grid: TileGrid, floor: Area): boolean {
  const waiting = new Set<number>();
  for (const [x, y] of tilesIn(floor)) {
    if (!blocksWalking(getTile(grid, x, y))) waiting.add(y * grid.size + x);
  }
  const [start] = waiting;
  if (start === undefined) return false;
  waiting.delete(start);
  const queue = [start];
  for (const index of queue) {
    for (const next of [index + 1, index - 1, index + grid.size, index - grid.size]) {
      if (waiting.delete(next)) queue.push(next);
    }
  }
  return waiting.size === 0;
}
