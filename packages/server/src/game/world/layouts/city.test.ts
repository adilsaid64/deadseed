import {
  type Area,
  type BiomeId,
  contains,
  FurnitureKind,
  type GameMap,
  Tile,
  tileAt,
} from "@deadseed/shared";
import { expect, test } from "vitest";
import { biomeOf } from "../biomes.ts";
import { generateMap } from "../generateMap.ts";
import { grown, tilesIn } from "../grid.ts";
import { townSquareArea } from "../places.ts";

function mapsOf(biome: BiomeId, count: number): GameMap[] {
  const codes: string[] = [];
  for (let number = 0; codes.length < count; number++) {
    const code = `${biome}-${number}`;
    if (biomeOf(code).id === biome) codes.push(code);
  }
  return codes.map((code) => generateMap(code));
}

const cities = mapsOf("city", 60);

const tilesOf = (map: GameMap, area: Area): Tile[] =>
  [...tilesIn(area)].map(([x, y]) => tileAt(map, x, y));

test("a city is packed with buildings, and always has a canal with ways across", () => {
  for (const map of cities) {
    expect(map.buildings.length).toBeGreaterThanOrEqual(8);
    const water = map.tiles.filter((tile) => tile === Tile.Water).length;
    expect(water).toBeGreaterThan(map.size * 3);
    // The avenue through the middle crosses it.
    const middle = map.size / 2;
    const alongs = Array.from({ length: map.size - 4 }, (_, along) => along + 2);
    expect(alongs.every((x) => tileAt(map, x, middle) !== Tile.Water)).toBe(true);
    expect(alongs.every((y) => tileAt(map, middle, y) !== Tile.Water)).toBe(true);
  }
});

test("there is room to walk round every building, and round everything in the street", () => {
  for (const map of cities) {
    const outside = map.furniture.filter(
      ({ x, y }) => !map.buildings.some((building) => contains(building, x, y)),
    );
    expect(outside.some(({ kind }) => kind === FurnitureKind.Car)).toBe(true);
    for (const area of [...map.buildings, ...outside]) {
      const around = [...tilesIn(grown(area, 1))]
        .filter(([x, y]) => !contains(area, x, y))
        .map(([x, y]) => tileAt(map, x, y));
      expect(around.every((tile) => tile === Tile.Grass || tile === Tile.Road)).toBe(true);
    }
  }
});

test("nothing stands in the town square", () => {
  for (const map of cities) {
    expect(new Set(tilesOf(map, townSquareArea(map)))).toEqual(new Set([Tile.Road]));
  }
});

test("only a city has things in the street", () => {
  for (const biome of ["town", "frozen", "dust", "marsh"] as const) {
    for (const map of mapsOf(biome, 5)) {
      const isInside = ({ x, y }: Area): boolean =>
        map.buildings.some((building) => contains(building, x, y));
      expect(map.furniture.every(isInside)).toBe(true);
    }
  }
});
