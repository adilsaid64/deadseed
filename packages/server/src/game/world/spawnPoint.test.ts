import { type Point, tuning } from "@deadseed/shared";
import { expect, test } from "vitest";
import { generateMap } from "./generateMap.ts";
import { safestSpawnPoint, spawnPoint } from "./spawnPoint.ts";

const map = generateMap("map-3");
const places = Array.from({ length: tuning.match.mostPlayers }, (_, place) =>
  spawnPoint(map, place),
);

test("coming back is as far from danger as possible", () => {
  const [danger] = places;
  if (!danger) throw new Error("There are no places");
  const { x, y } = safestSpawnPoint(map, { people: [], dangers: [danger] });
  const furthest = Math.max(...places.map((place) => distance(place, danger)));
  expect(distance({ x, y }, danger)).toBeCloseTo(furthest);
});

test("a whole match coming back at once each get their own place", () => {
  const people: Point[] = [];
  for (const _ of places) people.push(safestSpawnPoint(map, { people, dangers: [] }));
  expect(new Set(people.map(({ x, y }) => `${x},${y}`)).size).toBe(places.length);
  expect(places).toContainEqual(safestSpawnPoint(map, { people, dangers: [] }));
});

function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}
