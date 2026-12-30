import {
  createRandom,
  type GameMap,
  isLandmark,
  type Point,
  Tile,
  tileAt,
  tuning,
} from "@deadseed/shared";
import { expect, test } from "vitest";
import { generateMap } from "./generateMap.ts";
import { findShelters, placeIn, type Shelter } from "./shelters.ts";

const { squads, squadSize } = tuning.match;
const { tileSize } = tuning.world;

test("every squad has a landmark of its own, with room for all of them", () => {
  for (let number = 0; number < 40; number++) {
    const map = generateMap(`base-${number}`);
    const shelters = findShelters(map, createRandom(number));
    expect(new Set(shelters.map(({ index }) => index)).size).toBe(squads);
    for (const shelter of shelters) {
      expect(isLandmark(shelter.building.kind)).toBe(true);
      const people = fillUp(map, shelter, squadSize);
      expect(new Set(people).size).toBe(squadSize);
      for (const { x, y } of people) {
        expect(tileAt(map, Math.floor(x / tileSize), Math.floor(y / tileSize))).toBe(Tile.Floor);
      }
    }
  }
});

test("the order depends on the secret seed, not only on the map", () => {
  const map = generateMap("map-3");
  const kinds = (seed: number): number[] =>
    findShelters(map, createRandom(seed)).map(({ index }) => index);
  expect(kinds(1)).toEqual(kinds(1));
  expect(new Set([1, 2, 3, 4, 5].map((seed) => String(kinds(seed)))).size).toBeGreaterThan(1);
});

test("people come back beside their squad, unless something has got in", () => {
  const map = generateMap("map-3");
  const [shelter] = findShelters(map, createRandom(1));
  const [first, second] = shelter?.places ?? [];
  if (!shelter || !first || !second) throw new Error("There is no room in there");
  expect(placeIn(map, shelter, { people: [], dangers: [{ x: 0, y: 0 }] })).toEqual(first);
  expect(placeIn(map, shelter, { people: [first], dangers: [] })).toEqual(second);
  const away = placeIn(map, shelter, { people: [], dangers: [first] });
  expect(Math.hypot(away.x - first.x, away.y - first.y)).toBeGreaterThan(tileSize * 2);
});

function fillUp(map: GameMap, shelter: Shelter, count: number): Point[] {
  const people: Point[] = [];
  while (people.length < count) people.push(placeIn(map, shelter, { people, dangers: [] }));
  return people;
}
