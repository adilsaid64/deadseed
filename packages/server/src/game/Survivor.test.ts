import { Condition, Item, tuning, ZombieKind } from "@deadseed/shared";
import { expect, test } from "vitest";
import type { Survivor } from "./Survivor.ts";
import { personAt, still } from "./testing.ts";
import { healing, survival, zombieKinds } from "./tuning.ts";

test("bites wear someone down one at a time, until they die and come back", () => {
  const { mostHealth } = tuning.player;
  let deaths = 0;
  const person = personAt(400, 400, { onDeath: () => deaths++ });
  const { biteDamage } = zombieKinds[ZombieKind.Walker];
  person.bite(biteDamage);
  person.bite(biteDamage);
  expect(person.state.health).toBe(mostHealth - biteDamage);
  expect(person.state.hits).toBe(1);

  for (let tick = 0; person.isAlive && tick < 1000; tick++) {
    person.countTick();
    person.bite(biteDamage);
  }
  expect(person.state.health).toBe(0);
  person.bite(biteDamage);
  expect(deaths).toBe(1);
  for (let tick = 0; tick < survival.ticksDead - 1; tick++) person.countTick();
  expect(person.ticksDead).toBe(survival.ticksDead - 1);
  person.countTick();
  expect(person.ticksDead).toBe(survival.ticksDead);

  person.returnAt({ x: 500, y: 600 });
  person.bite(biteDamage);
  const { x, y, condition, health } = person.state;
  expect({ x, y, condition, health }).toEqual({
    x: 500,
    y: 600,
    condition: Condition.Up,
    health: 100,
  });
});

const holdingButton = { ...still, use: true, slot: 1 };
const field = { size: 40, tiles: new Uint8Array(40 * 40) };

/** Hurt, with a medkit in their hands. */
function patient(): Survivor {
  const person = personAt(400, 400);
  person.bag.add(Item.Medkit);
  person.state.slot = 1;
  person.state.holding = Item.Medkit;
  person.bite(80);
  return person;
}

test("a medkit takes a while to use, and is used up", () => {
  const person = patient();
  for (let tick = 1; tick < tuning.items[Item.Medkit].ticksToUse; tick++)
    person.act(holdingButton, field);
  expect(person.state.health).toBe(20);
  person.act(holdingButton, field);
  expect(person.state.health).toBe(20 + healing[Item.Medkit]);
  expect(person.state.holding).toBe(Item.Nothing);
});

test("being hurt, or letting go, means starting a medkit again", () => {
  const person = patient();
  for (let tick = 0; tick < 40; tick++) {
    person.act(holdingButton, field);
    person.countTick();
  }
  person.act({ ...holdingButton, use: false }, field);
  expect(person.state.healingTicks).toBe(0);
  person.act(holdingButton, field);
  person.beShot(10);
  expect(person.state.healingTicks).toBe(0);
  expect(person.state.holding).toBe(Item.Medkit);
});

test("nobody can waste a medkit when they aren't hurt", () => {
  const person = patient();
  person.returnAt({ x: 400, y: 400 });
  for (let tick = 0; tick < 100; tick++) person.act(holdingButton, field);
  expect(person.state.holding).toBe(Item.Medkit);
});

test("dying costs everything but a pistol", () => {
  const person = patient();
  person.pouch.add(Item.Shells, 20);
  expect(person.loseEverything()).toEqual([
    { item: Item.Medkit, count: 1 },
    { item: Item.Shells, count: 20 },
  ]);
  person.returnAt({ x: 400, y: 400 });
  expect(person.state.holding).toBe(Item.Pistol);
  expect([...person.state.bag].filter((item) => item !== Item.Nothing)).toEqual([Item.Pistol]);
  expect(person.pouch.empty()).toEqual([]);
});
