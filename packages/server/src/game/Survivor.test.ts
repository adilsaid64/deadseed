import { Condition, tuning, ZombieKind } from "@deadseed/shared";
import { expect, test } from "vitest";
import { Survivor } from "./Survivor.ts";
import { survival, zombieKinds } from "./tuning.ts";

test("bites wear someone down one at a time, until they die and come back", () => {
  const { mostHealth } = tuning.player;
  const person = new Survivor({ x: 400, y: 400, coat: 0 });
  const { biteDamage } = zombieKinds[ZombieKind.Walker];
  person.hurt(biteDamage);
  person.hurt(biteDamage);
  expect(person.state.health).toBe(mostHealth - biteDamage);
  expect(person.state.hits).toBe(1);

  for (let tick = 0; person.isAlive && tick < 1000; tick++) {
    person.countTick();
    person.hurt(biteDamage);
  }
  expect(person.state.health).toBe(0);
  for (let tick = 0; tick < survival.ticksDead - 1; tick++) person.countTick();
  expect(person.canReturn).toBe(false);
  person.countTick();
  expect(person.canReturn).toBe(true);

  person.returnAt({ x: 500, y: 600 });
  person.hurt(biteDamage);
  const { x, y, condition, health } = person.state;
  expect({ x, y, condition, health }).toEqual({
    x: 500,
    y: 600,
    condition: Condition.Up,
    health: 100,
  });
});
