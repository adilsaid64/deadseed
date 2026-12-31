import {
  type Area,
  Facing,
  type Furniture,
  type FurnitureKind,
  isSideways,
  pickFrom,
  type Random,
} from "@deadseed/shared";
import { tilesIn } from "../grid.ts";
import { furnitureSizes, type Side, type Step } from "./rooms.ts";

/** Places to try in turn, until enough things have been put down. */
interface Attempt {
  readonly places: Iterable<Furniture>;
  readonly most: number;
}

/** Whatever stands against a wall has its back to it. */
const FACES_AWAY_FROM: Readonly<Record<Side, Facing>> = {
  top: Facing.Down,
  right: Facing.Left,
  bottom: Facing.Up,
  left: Facing.Right,
};
const FACINGS = Object.values(Facing);
/** Places to try for each thing that can go anywhere. */
const TRIES_EACH = 12;

/** Where a step would like to put things. Whether there is room for them is checked later. */
export function attemptsFor(step: Step, floor: Area, random: Random): Attempt[] {
  switch (step.put) {
    case "against":
      return step.sides.map((side) => ({
        places: placesAlong(floor, side, step.kind, step.gap),
        most: step.most ?? Infinity,
      }));
    case "in rows":
      return [{ places: placesInRows(floor, step.kind, random), most: Infinity }];
    case "in the middle":
      return [{ places: placesNearMiddle(floor, step.kind, random), most: 1 }];
    case "anywhere":
      return [
        {
          places: randomPlaces(floor, step.kind, step.count * TRIES_EACH, random),
          most: step.count,
        },
      ];
  }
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
function* placesInRows(floor: Area, kind: FurnitureKind, random: Random): Generator<Furniture> {
  const facing = random() < 0.5 ? Facing.Down : Facing.Right;
  const { width, height } = turned(kind, facing, 0, 0);
  for (let y = 1; y + height < floor.height; y += height + 1) {
    for (let x = 1; x + width < floor.width; x += width + 1) {
      yield turned(kind, facing, floor.x + x, floor.y + y);
    }
  }
}

/** Everywhere it could go, either way round, starting from the middle. */
export function placesNearMiddle(floor: Area, kind: FurnitureKind, random: Random): Furniture[] {
  const facings = random() < 0.5 ? [Facing.Down, Facing.Right] : [Facing.Right, Facing.Down];
  const places = facings.flatMap((facing) =>
    [...tilesIn(floor)].map(([x, y]) => turned(kind, facing, x, y)),
  );
  const fromMiddle = ({ x, y, width, height }: Area): number =>
    Math.abs(x + width / 2 - floor.x - floor.width / 2) +
    Math.abs(y + height / 2 - floor.y - floor.height / 2);
  return places.sort((a, b) => fromMiddle(a) - fromMiddle(b));
}

/** Anywhere at all, facing any way. It may stick out, so check that it fits. */
export function* randomPlaces(
  floor: Area,
  kind: FurnitureKind,
  tries: number,
  random: Random,
): Generator<Furniture> {
  for (let count = 0; count < tries; count++) {
    const x = floor.x + Math.floor(random() * floor.width);
    const y = floor.y + Math.floor(random() * floor.height);
    yield turned(kind, pickFrom(FACINGS, random()), x, y);
  }
}

function turned(kind: FurnitureKind, facing: Facing, x: number, y: number): Furniture {
  const { wide, deep } = furnitureSizes[kind];
  const [width, height] = isSideways(facing) ? [deep, wide] : [wide, deep];
  return { kind, facing, x, y, width, height };
}
