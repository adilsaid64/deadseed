import {
  canSee,
  createRandom,
  isInBuilding,
  Tile,
  tileAt,
  tuning,
  ZombieKind,
} from "@deadseed/shared";
import { MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Doors } from "../Doors.ts";
import { personAt } from "../testing.ts";
import { nests } from "../tuning.ts";
import { generateMap } from "../world/generateMap.ts";
import { townSquare } from "../world/places.ts";
import { findShelters } from "../world/shelters.ts";
import { Horde } from "./Horde.ts";

const { tileSize } = tuning.world;

function startNests(mapCode = "map-3") {
  const map = generateMap(mapCode);
  const { doors: doorStates, zombies } = new MatchState();
  const doors = new Doors(map, doorStates, { of: () => new Set(), openTo: () => new Set() });
  const theHorde = new Horde({
    map,
    doors,
    states: zombies,
    random: createRandom(1),
    mostAlive: 0,
    hasNests: true,
  });
  const [first, second] = findShelters(map, createRandom(1));
  if (!first || !second) throw new Error("There aren't enough bases");
  const { x, y } = townSquare(map);
  const person = personAt(x, y);
  person.bite = () => {};
  const inside = ({ building }: typeof first) =>
    [...zombies.values()].filter((zombie) => isInBuilding(map, building, zombie));
  const placesNow = (): number[] => [...zombies.values()].flatMap(({ x, y }) => [x, y]);
  return { map, theHorde, zombies, first, second, person, inside, placesNow };
}

test("every base has room for a nest, on bare floor, with runners among them", () => {
  for (let number = 0; number < 30; number++) {
    const { map, theHorde, first, person, inside } = startNests(`nest-${number}`);
    theHorde.infest(first.index, [person]);
    const sleepers = inside(first);
    expect(sleepers).toHaveLength(nests.startWith);
    expect(sleepers.some(({ kind }) => kind === ZombieKind.Runner)).toBe(true);
    for (const { x, y } of sleepers) {
      expect(tileAt(map, Math.floor(x / tileSize), Math.floor(y / tileSize))).toBe(Tile.Floor);
    }
  }
});

test("they sleep until someone comes in, or shoots one, and then all wake", () => {
  const { map, theHorde, first, second, person, placesNow, inside } = startNests();
  theHorde.infest(first.index, [person]);
  const asleep = placesNow();
  for (let tick = 0; tick < 300; tick++) theHorde.step([person]);
  expect(placesNow()).toEqual(asleep);

  theHorde.infest(second.index, [person]);
  const others = inside(second).map(({ x, y }) => [x, y]);
  theHorde.living[0]?.beShot(1, 0, map);
  theHorde.step([person]);
  const states = theHorde.living.map(({ isAsleep }) => isAsleep);
  expect(states.filter((isAsleep) => !isAsleep)).toHaveLength(nests.startWith);
  // The other base has heard nothing.
  expect(inside(second).map(({ x, y }) => [x, y])).toEqual(others);

  const [place] = second.places;
  if (place) person.state.assign(place);
  theHorde.step([person]);
  expect(theHorde.living.every(({ isAsleep }) => !isAsleep)).toBe(true);
});

test("once a base is taken its sleepers go, and the other nests grow", () => {
  const { theHorde, first, second, person, inside } = startNests();
  theHorde.infest(first.index, [person]);
  theHorde.infest(second.index, [person]);
  theHorde.leaveNest(first.index, [person]);
  expect(inside(first)).toHaveLength(0);
  expect(inside(second)).toHaveLength(nests.startWith + nests.growBy);
});

test("nothing is left in there for a squad that is given a base, even if it was awake", () => {
  const { theHorde, first, person, inside, map } = startNests();
  theHorde.infest(first.index, [person]);
  theHorde.living[0]?.beShot(1, 0, map);
  theHorde.step([person]);
  expect(inside(first).length).toBeGreaterThan(0);
  theHorde.leaveNest(first.index, [person]);
  expect(inside(first)).toHaveLength(0);
});

test("nobody sees one appear, and none come into a building with someone in it", () => {
  const { map, theHorde, first, second, person, inside } = startNests();
  theHorde.infest(first.index, [person]);
  theHorde.infest(second.index, [person]);
  const before = new Set(inside(second));
  const [place] = second.places;
  if (place) person.state.assign({ ...place, aim: 0 });
  theHorde.leaveNest(first.index, [person]);
  const added = inside(second).filter((zombie) => !before.has(zombie));
  expect(added.length).toBeGreaterThan(0);
  for (const zombie of added) expect(canSee(person.state, zombie, map)).toBe(false);

  if (place) person.state.assign(first.places[0] ?? place);
  theHorde.infest(first.index, [person]);
  expect(inside(first)).toHaveLength(0);
});
