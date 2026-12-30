import {
  blocksMoving,
  Condition,
  contains,
  createRandom,
  Item,
  isBlocked,
  isLandmark,
  LANDMARKS,
  type PlayerInput,
  packTiles,
  Tile,
  type Tile as TileType,
  takeTurn,
  tileAt,
  unpackTiles,
} from "@deadseed/shared";
import { expect, test } from "vitest";
import { townSquare } from "../testing.ts";
import { landmarkNeeds } from "./buildings/plans.ts";
import { blocksWalking, distancesFrom } from "./distances.ts";
import { generateMap } from "./generateMap.ts";
import { tilesIn } from "./grid.ts";

/** 1,000 maps, in blocks so that none of them takes long. */
const BLOCKS = [0, 200, 400, 600, 800];

test.each(BLOCKS)("200 maps from map-%i can each be walked around", (first) => {
  for (let number = first; number < first + 200; number++) {
    const map = generateMap(`map-${number}`);
    const distances = distancesFrom(map, [((map.size + 1) * map.size) / 2], blocksWalking);
    const open = map.tiles.reduce((n, tile) => n + (blocksWalking(tile as TileType) ? 0 : 1), 0);
    const reachable = distances.reduce((count, distance) => count + (distance >= 0 ? 1 : 0), 0);
    expect(reachable / open, `map-${number}`).toBeGreaterThanOrEqual(0.8);

    const cutOff = map.tiles.findIndex((tile, at) => tile === Tile.Floor && distances[at] === -1);
    expect(cutOff, `a floor in map-${number}`).toBe(-1);
  }
});

test("the same code always grows the same map", () => {
  for (let number = 0; number < 100; number++) {
    expect(generateMap(`map-${number}`)).toEqual(generateMap(`map-${number}`));
  }
});

test("every map has one of each landmark, with what it is for inside, and no two alike", () => {
  const seen = new Set<string>();
  for (let number = 0; number < 200; number++) {
    const { buildings, furniture } = generateMap(`map-${number}`);
    for (const landmark of LANDMARKS) {
      const [building, another] = buildings.filter(({ kind }) => kind === landmark);
      if (!building || another) throw new Error(`map-${number} should have one ${landmark}`);
      const inside = furniture.filter(({ x, y }) => contains(building, x, y));
      expect(
        inside.map(({ kind }) => kind),
        `map-${number}`,
      ).toContain(landmarkNeeds[landmark]);
      const { x: left, y: top } = building;
      seen.add(JSON.stringify(inside.map(({ x, y, kind }) => [landmark, kind, x - left, y - top])));
    }
  }
  expect(seen.size).toBeGreaterThan(200 * LANDMARKS.length * 0.95);
});

test("a landmark is sealed: with its two doors shut, there is no way in", () => {
  for (let number = 0; number < 200; number++) {
    const map = generateMap(`map-${number}`);
    const bases = map.buildings.filter(({ kind }) => isLandmark(kind));
    expect(map.doors).toHaveLength(bases.length * 2);
    const start = ((map.size + 1) * map.size) / 2;
    const reached = distancesFrom(map, [start], blocksMoving);
    for (const base of bases) {
      expect(map.doors.filter(({ x, y }) => contains(base, x, y))).toHaveLength(2);
      const isOpen = [...tilesIn(base)].some(
        ([x, y]) => tileAt(map, x, y) === Tile.Floor && (reached[y * map.size + x] ?? -1) >= 0,
      );
      expect(isOpen, `map-${number}`).toBe(false);
    }
  }
});

test("furniture fills exactly the tiles it says, and nothing overlaps", () => {
  for (let number = 0; number < 50; number++) {
    const { tiles, size, furniture } = generateMap(`map-${number}`);
    const taken = furniture.flatMap((piece) => [...tilesIn(piece)].map(([x, y]) => y * size + x));
    expect(new Set(taken).size).toBe(taken.length);
    const solid = [...tiles.keys()].filter((index) => tiles[index] === Tile.Furniture);
    expect(taken.sort((a, b) => a - b)).toEqual(solid);
  }
});

test("a bigger world works too", () => {
  const map = generateMap("big", 128);
  expect(map.tiles.length).toBe(128 * 128);
  expect(map.tiles).toContain(Tile.Wall);
});

test("a map survives being sent to a browser", () => {
  const { tiles } = generateMap("sent");
  expect(unpackTiles(packTiles(tiles))).toEqual(tiles);
  expect(() => unpackTiles("0129")).toThrow("no tile 9");
  expect(() => unpackTiles("01x")).toThrow("no tile x");
});

test("nobody ends up inside a wall, whatever they press", () => {
  const random = createRandom(1);
  const justAPistol = {
    bag: [Item.Pistol],
    lightGained: 0,
    heavyGained: 0,
    shellsGained: 0,
  };
  const choose = (): number => Math.floor(random() * 3) - 1;
  for (let number = 0; number < 40; number++) {
    const map = generateMap(`walk-${number}`);
    const spawn = townSquare(map);
    const body = {
      ...spawn,
      aim: 0,
      headingX: 1,
      headingY: 0,
      dashTicksLeft: 0,
      dashCooldownTicks: 0,
      shotCooldownTicks: 0,
      slot: 0,
      holding: Item.Pistol,
      lightFired: 0,
      heavyFired: 0,
      shellsFired: 0,
      shots: 0,
      condition: Condition.Up,
    };
    expect(isBlocked(map, body.x, body.y)).toBe(false);
    const still = { aim: 0, use: false, repair: false, slot: 0, pickUp: false, drop: false };
    let input: PlayerInput = { ...still, moveX: 0, moveY: 0, dash: false };
    for (let tick = 0; tick < 1500; tick++) {
      if (tick % 20 === 0) {
        input = { ...still, moveX: choose(), moveY: choose(), dash: true };
      }
      takeTurn(body, input, map, justAPistol);
      expect(isBlocked(map, body.x, body.y)).toBe(false);
    }
  }
});
