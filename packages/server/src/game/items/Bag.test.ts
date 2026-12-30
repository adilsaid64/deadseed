import { ammoLeft, Item, tuning } from "@deadseed/shared";
import { PlayerState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Bag } from "./Bag.ts";

const one = (item: Exclude<Item, typeof Item.Nothing>) => ({ item, count: 1 });
const rounds = (count: number) => ({ item: Item.Ammo, count });

function newBag(): { bag: Bag; carrier: PlayerState } {
  const carrier = new PlayerState().assign({
    slot: 0,
    holding: Item.Nothing,
    ammoGained: 0,
    ammoFired: 0,
  });
  return { bag: new Bag(carrier), carrier };
}

test("holds five things, then swaps what is in your hands", () => {
  const { bag, carrier } = newBag();
  for (const item of [Item.Pistol, Item.Shotgun, Item.Medkit, Item.Medkit, Item.Rifle]) {
    expect(bag.add(one(item))).toBeUndefined();
  }
  expect(carrier.bag).toHaveLength(tuning.bag.places);
  expect(carrier.holding).toBe(Item.Pistol);
  carrier.slot = 1;
  expect(bag.add(one(Item.Medkit))).toEqual(one(Item.Shotgun));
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
  bag.add(one(Item.Pistol));
  carrier.slot = 3;
  bag.add(one(Item.Rifle));
  expect(carrier.bag[3]).toBe(Item.Rifle);
  expect(carrier.holding).toBe(Item.Rifle);
});

test("ammo piles up in one place, and leaves behind what doesn't fit", () => {
  const { bag, carrier } = newBag();
  const { mostAmmo } = tuning.bag;
  bag.add(one(Item.Rifle));
  bag.add(rounds(20));
  expect(bag.add(rounds(mostAmmo - 10))).toEqual(rounds(10));
  expect(ammoLeft(carrier)).toBe(mostAmmo);
  expect(bag.add(rounds(5))).toEqual(rounds(5));
  expect([...carrier.bag].filter((item) => item === Item.Ammo)).toHaveLength(1);
});

test("ammo can be dropped, and stops taking up a place once it is all fired", () => {
  const { bag, carrier } = newBag();
  bag.add(rounds(20));
  carrier.ammoFired += 5;
  bag.clearSpentAmmo();
  expect(bag.takeFromHands()).toEqual(rounds(15));
  expect(ammoLeft(carrier)).toBe(0);

  bag.add(rounds(3));
  carrier.ammoFired += 3;
  bag.clearSpentAmmo();
  expect(carrier.bag[0]).toBe(Item.Nothing);
  expect(carrier.holding).toBe(Item.Nothing);
});

test("emptying it gives back everything, once", () => {
  const { bag } = newBag();
  bag.add(one(Item.Rifle));
  bag.add(rounds(12));
  expect(bag.empty()).toEqual([one(Item.Rifle), rounds(12)]);
  expect(bag.empty()).toEqual([]);
});
