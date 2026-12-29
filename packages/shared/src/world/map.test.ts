import { expect, test } from "vitest";
import { hashText } from "../random.ts";
import { generateMap } from "./map.ts";
import { blocksWalking, Tile, type Tile as TileType, walkingDistances } from "./tiles.ts";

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
    expect([map.name, map.biome.name, hashText(map.tiles.join(""))]).toEqual([name, biome, tiles]);
  }
});

test("1,000 maps can each be walked around, and come out the same twice", () => {
  for (let number = 0; number < 1000; number++) {
    const map = generateMap(`map-${number}`);
    expect(generateMap(`map-${number}`).tiles).toEqual(map.tiles);

    const distances = walkingDistances(map, map.size / 2, map.size / 2);
    const open = map.tiles.reduce((n, tile) => n + (blocksWalking(tile as TileType) ? 0 : 1), 0);
    const reachable = distances.reduce((count, distance) => count + (distance >= 0 ? 1 : 0), 0);
    expect(reachable / open, map.code).toBeGreaterThanOrEqual(0.8);
  }
});

test("a bigger world works too", () => {
  const map = generateMap("big", 128);
  expect(map.tiles.length).toBe(128 * 128);
  expect(map.tiles).toContain(Tile.Wall);
});
