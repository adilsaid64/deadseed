import { expect, test } from "vitest";
import { Condition, Item, type RealItem } from "../kinds.ts";
import { bag } from "../tuning.ts";
import { Tile } from "../world/tiles.ts";
import { fitInBag, nextPickUp } from "./pickUp.ts";
import { bodyAt, openField } from "./testing.ts";

const { Nothing, Pistol, Rifle, Medkit, Ammo } = Item;

const personAt = (x: number) => ({
  ...bodyAt(x, 420),
  bag: [Pistol, Nothing, Nothing, Nothing, Nothing] as Item[],
  ammoGained: 0,
});
const lyingAt = (x: number, item: RealItem = Medkit) => ({ x, y: 420, item });

/** Where the thing they would get is. */
function nextFor(person: ReturnType<typeof personAt>, things: ReturnType<typeof lyingAt>[]) {
  const lying = things.map((thing, index) => [String(index), thing] as const);
  return nextPickUp(openField(), person, lying)?.thing.x;
}

test("the nearest thing is picked up, even from behind, but not from too far away", () => {
  const [near, behind, far] = [lyingAt(460), lyingAt(395), lyingAt(420 + bag.reach + 1)];
  expect(nextFor(personAt(420), [far, near, behind])).toBe(behind.x);
  expect(nextFor(personAt(420), [far, near])).toBe(near.x);
  expect(nextFor(personAt(420), [far])).toBeUndefined();
});

test("nothing can be taken through a wall", () => {
  const map = openField();
  const lying = [["beyond", lyingAt(485)]] as const;
  expect(nextPickUp(map, personAt(436), lying)?.id).toBe("beyond");
  for (let y = 0; y < map.size; y++) map.tiles[y * map.size + 11] = Tile.Wall;
  expect(nextPickUp(map, personAt(436), lying)).toBeUndefined();
});

test("the dead can't take anything", () => {
  const dead = { ...personAt(420), condition: Condition.Dead };
  expect(nextFor(dead, [lyingAt(430)])).toBeUndefined();
});

test("ammo is passed over once they can't carry more", () => {
  const person = { ...personAt(420), bag: [Pistol, Ammo, Nothing], ammoGained: bag.mostAmmo };
  const [ammo, rifle] = [lyingAt(425, Ammo), lyingAt(440, Rifle)];
  expect(nextFor(person, [ammo, rifle])).toBe(rifle.x);
  expect(nextFor({ ...person, ammoFired: 1 }, [ammo, rifle])).toBe(ammo.x);
});

test("a full bag swaps, but always has room for ammo to pile up", () => {
  const carrier = { bag: [Pistol, Rifle, Ammo], holding: Pistol, ammoGained: 5, ammoFired: 0 };
  expect(fitInBag(carrier, Medkit)).toBe("swaps");
  expect(fitInBag(carrier, Ammo)).toBe("fits");
  expect(fitInBag({ ...carrier, bag: [Pistol, Rifle, Medkit] }, Ammo)).toBe("swaps");
  expect(fitInBag({ ...carrier, bag: [Pistol, Nothing, Ammo] }, Medkit)).toBe("fits");
});

test("swapping something for the same thing is passed over", () => {
  const person = { ...personAt(420), bag: [Rifle, Pistol, Medkit], holding: Rifle };
  const [same, other] = [lyingAt(425, Rifle), lyingAt(440, Medkit)];
  expect(nextFor(person, [same, other])).toBe(other.x);
  expect(nextFor({ ...person, holding: Pistol }, [same, other])).toBe(same.x);
});
