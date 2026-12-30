import { expect, test } from "vitest";
import { Condition, Item } from "../kinds.ts";
import { act, bodyAt, noAmmo, openField, still } from "./testing.ts";

test("the dead don't move, turn, dash or shoot", () => {
  const body = { ...bodyAt(400, 400), condition: Condition.Dead };
  const before = { ...body };
  act(body, { ...still, moveX: 1, moveY: 1, aim: 2, dash: true, use: true }, openField());
  expect(body).toEqual(before);
});

test("the dead can still choose what to hold when they come back", () => {
  const body = { ...bodyAt(400, 400), condition: Condition.Dead };
  const carried = { bag: [Item.Pistol, Item.Medkit], ...noAmmo };
  act(body, { ...still, slot: 1 }, openField(), carried);
  expect(body.holding).toBe(Item.Medkit);
});
