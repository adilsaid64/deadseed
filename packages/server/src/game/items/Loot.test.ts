import {
  ammoLeft,
  BuildingKind,
  createRandom,
  type GameMap,
  Item,
  isAmmo,
  isGun,
  Tile,
  tileAtPoint,
  tuning,
} from "@deadseed/shared";
import { type GroundItemState, MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { personAt } from "../testing.ts";
import { finds, loot, stocks } from "../tuning.ts";
import { generateMap } from "../world/generateMap.ts";
import { contains } from "../world/grid.ts";
import { Loot } from "./Loot.ts";

const { tileSize } = tuning.world;

function lootOn(map: GameMap, seed = 1) {
  const { groundItems } = new MatchState();
  const all = new Loot({ map, states: groundItems, random: createRandom(seed) });
  return { all, items: (): GroundItemState[] => [...groundItems.values()] };
}

/** Bare grass, with nothing on it but what a test drops. */
function field(): GameMap {
  const tiles = new Uint8Array(40 * 40);
  return { size: 40, tiles, artSeed: 1, biome: "town", buildings: [], furniture: [] };
}

test("every building holds what it should, on bare floor and not on top of each other", () => {
  for (let number = 0; number < 60; number++) {
    const map = generateMap(`map-${number}`);
    const items = lootOn(map, number).items();
    expect(new Set(items.map(({ x, y }) => `${x},${y}`)).size).toBe(items.length);
    for (const { x, y } of items) expect(tileAtPoint(map, x, y)).toBe(Tile.Floor);
    for (const building of map.buildings) {
      const inside = items
        .filter(({ x, y }) =>
          contains(building, Math.floor(x / tileSize), Math.floor(y / tileSize)),
        )
        .map(({ item }) => item);
      for (const item of new Set(stocks[building.kind].mustHave)) {
        const wanted = stocks[building.kind].mustHave.filter((other) => other === item).length;
        const found = inside.filter((other) => other === item).length;
        expect(found, `map-${number}, building ${building.kind}`).toBeGreaterThanOrEqual(wanted);
      }
    }
  }
});

test("where things are depends on the secret, not only on the map everyone can see", () => {
  const map = generateMap("map-1");
  const places = (seed: number): string => JSON.stringify(lootOn(map, seed).items());
  expect(places(1)).toBe(places(1));
  expect(places(1)).not.toBe(places(2));
});

test("a full bag swaps, and nothing is ever lost", () => {
  const { all, items } = lootOn(field());
  const person = personAt(400, 400);
  const wanted = [Item.Shotgun, Item.Rifle, Item.Medkit, Item.Medkit, Item.Rifle] as const;
  for (const item of wanted) {
    all.drop([{ item, count: 1 }], person.state);
    all.pickUp(person.state, person.bag);
  }
  expect(items().map(({ item }) => item)).toEqual([Item.Pistol]);
  expect(person.state.holding).toBe(Item.Rifle);
  all.pickUp(person.state, person.bag);
  expect(items().map(({ item }) => item)).toEqual([Item.Rifle]);
  expect(person.state.holding).toBe(Item.Pistol);
});

test("two people can't take the same thing", () => {
  const { all, items } = lootOn(field());
  const [first, second] = [personAt(400, 400), personAt(400, 400)];
  all.drop([{ item: Item.Rifle, count: 1 }], first.state);
  for (const { state, bag } of [first, second]) all.pickUp(state, bag);
  expect([...first.state.bag]).toContain(Item.Rifle);
  expect([...second.state.bag]).not.toContain(Item.Rifle);
  expect(items()).toEqual([]);
});

test("ammo is collected by walking over it, however full your bag is", () => {
  const { all, items } = lootOn(field());
  const { bag, pouch, state } = personAt(400, 400);
  for (let place = 0; place < tuning.bag.places; place++) bag.add(Item.Medkit);
  all.drop([{ item: Item.Shells, count: 8 }], { x: 400 + loot.dropsWithin * 3, y: 400 });
  all.collectAmmo(state, pouch);
  expect(items()).toHaveLength(1);
  const [pile] = items();
  if (!pile) throw new Error("No ammo");
  all.pickUp(state, bag);
  all.collectAmmo(pile, pouch);
  expect(items()).toEqual([]);
  expect(ammoLeft(Item.Shells, state, state)).toBe(8);
  expect([...state.bag]).not.toContain(Item.Shells);
});

test("ammo that doesn't fit stays in its pile, and other things stay where they are", () => {
  const { all, items } = lootOn(field());
  const { pouch, state } = personAt(400, 400);
  pouch.add(Item.HeavyRounds, tuning.pouch[Item.HeavyRounds] - 5);
  all.drop([{ item: Item.HeavyRounds, count: 20 }], state);
  all.drop([{ item: Item.Rifle, count: 1 }], state);
  for (let tick = 0; tick < 2; tick++) all.collectAmmo(state, pouch);
  expect(items().map(({ item, count }) => ({ item, count }))).toEqual([
    { item: Item.HeavyRounds, count: 15 },
    { item: Item.Rifle, count: 1 },
  ]);
});

test("things that get used up come back once nobody is looking, but guns never do", () => {
  const map = generateMap("map-1");
  const armoury = map.buildings.find(({ kind }) => kind === BuildingKind.Armoury);
  if (!armoury) throw new Error("No armoury");
  const { groundItems } = new MatchState();
  const all = new Loot({ map, states: groundItems, random: createRandom(1) });
  const used = [...groundItems.values()].filter(({ item }) => finds[item].comesBack);
  const [watched] = used;
  if (!watched) throw new Error("Nothing to find");
  const watcher = personAt(watched.x - 20, watched.y);
  groundItems.clear();

  for (let tick = 0; tick < loot.ticksToRefill - 1; tick++) all.step([]);
  expect(groundItems.size).toBe(0);
  all.step([watcher.state]);
  const back = [...groundItems.values()];
  expect(back.some(({ item }) => !isAmmo(item) && isGun(item))).toBe(false);
  expect(back.some(({ x, y }) => x === watched.x && y === watched.y)).toBe(false);
  all.step([]);
  expect(groundItems.size).toBe(used.length);
});
