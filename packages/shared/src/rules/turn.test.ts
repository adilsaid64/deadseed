import { expect, test } from "vitest";
import { Condition } from "../kinds.ts";
import { bodyAt, openField } from "./testing.ts";
import { takeTurn } from "./turn.ts";

test("the dead don't move, turn, dash or shoot", () => {
  const body = { ...bodyAt(400, 400), condition: Condition.Dead };
  const before = { ...body };
  takeTurn(body, { moveX: 1, moveY: 1, aim: 2, dash: true, shoot: true }, openField());
  expect(body).toEqual(before);
});
