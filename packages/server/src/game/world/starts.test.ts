import {
  createRandom,
  type GameMap,
  isBlocked,
  type Point,
  stanceAt,
  tuning,
} from "@deadseed/shared";
import { expect, test } from "vitest";
import { generateMap } from "./generateMap.ts";
import { ringAround, SquadStarts, safestOf, townSquare } from "./starts.ts";

const { squads } = tuning.match;

const alone = { people: [], dangers: [] };

/** Where the first of each squad starts. */
function firstPlaces(map: GameMap, seed: number): Point[] {
  const starts = new SquadStarts(map, createRandom(seed));
  return Array.from({ length: squads }, (_, squad) => starts.placeFor(squad, alone));
}

test("every squad starts on dry open ground, well away from the others", () => {
  for (let number = 0; number < 40; number++) {
    const map = generateMap(`start-${number}`);
    const starts = new SquadStarts(map, createRandom(number));
    const places = firstPlaces(map, number);
    places.forEach((first, squad) => {
      const second = starts.placeFor(squad, { people: [first], dangers: [] });
      expect(distance(first, second)).toBeGreaterThan(30);
      for (const place of [first, second]) {
        expect(isBlocked(map, place.x, place.y)).toBe(false);
        expect(stanceAt(map, place)).toBe("walking");
      }
      const others = places.filter((_, other) => other !== squad);
      const nearest = Math.min(...others.map((other) => distance(first, other)));
      expect(nearest, `map ${number}`).toBeGreaterThan(400);
    });
  }
});

test("where squads start depends on the secret seed, not only on the map", () => {
  const map = generateMap("map-3");
  expect(firstPlaces(map, 1)).toEqual(firstPlaces(map, 1));
  expect(firstPlaces(map, 1)).not.toEqual(firstPlaces(map, 2));
});

const places = ringAround(townSquare(generateMap("map-3")), 4);

test("coming back is as far from danger as possible", () => {
  const [danger, , opposite] = places;
  if (!danger) throw new Error("There are no places");
  expect(safestOf(places, { people: [], dangers: [danger] })).toEqual(opposite);
});

test("a whole squad coming back at once each get their own place", () => {
  const people: Point[] = [];
  for (const _ of places) people.push(safestOf(places, { people, dangers: [] }));
  expect(new Set(people)).toEqual(new Set(places));
  expect(places).toContain(safestOf(places, { people, dangers: [] }));
});

function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}
