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
import { type Base, Bases, placeIn } from "./Bases.ts";
import { generateMap } from "./generateMap.ts";

const { squads, squadSize } = tuning.match;
const { tileSize } = tuning.world;

function basesOf(map: GameMap, seed: number): Base[] {
  const bases = new Bases(map, createRandom(seed));
  return Array.from({ length: squads }, (_, squad) => bases.of(squad));
}

test("every squad has a landmark of its own, with room for all of them", () => {
  for (let number = 0; number < 40; number++) {
    const map = generateMap(`base-${number}`);
    const bases = basesOf(map, number);
    expect(new Set(bases.map(({ index }) => index)).size).toBe(squads);
    for (const base of bases) {
      expect(isLandmark(base.building.kind)).toBe(true);
      const people = fillUp(map, base, squadSize);
      expect(new Set(people).size).toBe(squadSize);
      for (const { x, y } of people) {
        expect(tileAt(map, Math.floor(x / tileSize), Math.floor(y / tileSize))).toBe(Tile.Floor);
      }
    }
  }
});

test("which base a squad gets depends on the secret seed, not only on the map", () => {
  const map = generateMap("map-3");
  const kinds = (seed: number): number[] => basesOf(map, seed).map(({ index }) => index);
  expect(kinds(1)).toEqual(kinds(1));
  expect(new Set([1, 2, 3, 4, 5].map((seed) => String(kinds(seed)))).size).toBeGreaterThan(1);
});

test("people come back beside their squad, unless something has got in", () => {
  const map = generateMap("map-3");
  const [base] = basesOf(map, 1);
  const [first, second] = base?.places ?? [];
  if (!base || !first || !second) throw new Error("There is no room in there");
  expect(placeIn(map, base, { people: [], dangers: [{ x: 0, y: 0 }] })).toEqual(first);
  expect(placeIn(map, base, { people: [first], dangers: [] })).toEqual(second);
  const away = placeIn(map, base, { people: [], dangers: [first] });
  expect(Math.hypot(away.x - first.x, away.y - first.y)).toBeGreaterThan(tileSize * 2);
});

function fillUp(map: GameMap, base: Base, count: number): Point[] {
  const people: Point[] = [];
  while (people.length < count) people.push(placeIn(map, base, { people, dangers: [] }));
  return people;
}
