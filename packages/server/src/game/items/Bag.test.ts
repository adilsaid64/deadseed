import { Item, tuning } from "@deadseed/shared";
import { PlayerState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Bag } from "./Bag.ts";

function newBag(): { bag: Bag; carrier: PlayerState } {
  const carrier = new PlayerState().assign({ slot: 0, holding: Item.Nothing });
  return { bag: new Bag(carrier), carrier };
}

test("holds five things, then swaps what is in your hands", () => {
  const { bag, carrier } = newBag();
  for (const item of [Item.Pistol, Item.Shotgun, Item.Medkit, Item.Medkit, Item.Rifle]) {
    expect(bag.add(item)).toBeUndefined();
  }
  expect(carrier.bag).toHaveLength(tuning.bag.places);
  expect(carrier.holding).toBe(Item.Pistol);
  carrier.slot = 1;
  expect(bag.add(Item.Medkit)).toBe(Item.Shotgun);
  expect([...carrier.bag]).toEqual([
    Item.Pistol,
    Item.Medkit,
    Item.Medkit,
    Item.Medkit,
    Item.Rifle,
  ]);
  expect(carrier.holding).toBe(Item.Medkit);
});

test("fills your hands first if they are empty", () => {
  const { bag, carrier } = newBag();
  bag.add(Item.Pistol);
  carrier.slot = 3;
  bag.add(Item.Rifle);
  expect(carrier.bag[3]).toBe(Item.Rifle);
  expect(carrier.holding).toBe(Item.Rifle);
});

test("emptying it gives back everything, once", () => {
  const { bag } = newBag();
  bag.add(Item.Rifle);
  bag.add(Item.Medkit);
  expect(bag.empty()).toEqual([Item.Rifle, Item.Medkit]);
  expect(bag.empty()).toEqual([]);
});
