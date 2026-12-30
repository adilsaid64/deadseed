import { ammoLeft, Item, tuning } from "@deadseed/shared";
import { expect, test } from "vitest";
import { personAt } from "../testing.ts";

test("each kind has its own room, and says how much of it was taken", () => {
  const { pouch, state } = personAt(400, 400);
  const most = tuning.pouch[Item.Shells];
  expect(pouch.add(Item.Shells, most - 2)).toBe(most - 2);
  expect(pouch.add(Item.Shells, 8)).toBe(2);
  expect(pouch.add(Item.Shells, 8)).toBe(0);
  expect(pouch.add(Item.HeavyRounds, 20)).toBe(20);
  expect(ammoLeft(Item.Shells, state, state)).toBe(most);
  expect(ammoLeft(Item.LightRounds, state, state)).toBe(0);
});

test("firing makes room, and emptying it gives back what is left, once", () => {
  const { pouch, state } = personAt(400, 400);
  pouch.add(Item.HeavyRounds, tuning.pouch[Item.HeavyRounds]);
  pouch.add(Item.LightRounds, 5);
  state.heavyFired += 3;
  expect(pouch.add(Item.HeavyRounds, 20)).toBe(3);
  state.lightFired += 5;
  expect(pouch.empty()).toEqual([
    { item: Item.HeavyRounds, count: tuning.pouch[Item.HeavyRounds] },
  ]);
  expect(pouch.empty()).toEqual([]);
});
