import {
  Condition,
  createRandom,
  Gun,
  hashText,
  isBlocked,
  type PlayerInput,
  packTiles,
  Tile,
  type Tile as TileType,
  takeTurn,
  unpackTiles,
} from "@deadseed/shared";
import { expect, test } from "vitest";
import { BIOMES } from "./biomes.ts";
import { blocksWalking, distancesFrom } from "./distances.ts";
import { generateMap } from "./generateMap.ts";
import { spawnPoint } from "./spawnPoint.ts";

/** Fingerprints made by running the prototype's own generator in deadseed.html. */
const PROTOTYPE_MAPS = [
  {
    code: "map-0",
    name: "Ravenford",
    biome: "Overgrown town",
    tiles: 899221139,
  },
  {
    code: "map-1",
    name: "Coldstead",
    biome: "Drowned marsh",
    tiles: 2473870965,
  },
  {
    code: "map-2",
    name: "Coldhaven",
    biome: "Dust bowl",
    tiles: 2026340581,
  },
  {
    code: "map-3",
    name: "Ravenstead",
    biome: "Frozen outpost",
    tiles: 3197240700,
  },
  {
    code: "map-4",
    name: "Millwick",
    biome: "Overgrown town",
    tiles: 307901877,
  },
  {
    code: "deadseed",
    name: "Thorngate",
    biome: "Dust bowl",
    tiles: 1121383486,
  },
  {
    code: "k7x2",
    name: "Ashgate",
    biome: "Frozen outpost",
    tiles: 4026418863,
  },
  {
    code: "hollow-4821",
    name: "Hollowfield",
    biome: "Overgrown town",
    tiles: 4140424235,
  },
];

test("grows exactly the same maps as the prototype", () => {
  for (const { code, name, biome, tiles } of PROTOTYPE_MAPS) {
    const map = generateMap(code);
    const biomeName = BIOMES.find(({ id }) => id === map.biome)?.name;
    expect([map.name, biomeName, hashText(packTiles(map.tiles))]).toEqual([name, biome, tiles]);
  }
});

test("1,000 maps can each be walked around, and come out the same twice", () => {
  for (let number = 0; number < 1000; number++) {
    const map = generateMap(`map-${number}`);
    expect(generateMap(`map-${number}`).tiles).toEqual(map.tiles);

    const distances = distancesFrom(map, [((map.size + 1) * map.size) / 2], blocksWalking);
    const open = map.tiles.reduce((n, tile) => n + (blocksWalking(tile as TileType) ? 0 : 1), 0);
    const reachable = distances.reduce((count, distance) => count + (distance >= 0 ? 1 : 0), 0);
    expect(reachable / open, `map-${number}`).toBeGreaterThanOrEqual(0.8);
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
  const choose = (): number => Math.floor(random() * 3) - 1;
  for (let number = 0; number < 40; number++) {
    const map = generateMap(`walk-${number}`);
    const spawn = spawnPoint(map, number % 12);
    const body = {
      ...spawn,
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
    expect(isBlocked(map, body.x, body.y)).toBe(false);
    let input: PlayerInput = { moveX: 0, moveY: 0, aim: 0, dash: false, shoot: false };
    for (let tick = 0; tick < 1500; tick++) {
      if (tick % 20 === 0) {
        input = { moveX: choose(), moveY: choose(), aim: 0, dash: true, shoot: false };
      }
      takeTurn(body, input, map);
      expect(isBlocked(map, body.x, body.y)).toBe(false);
    }
  }
});
