import { NOBODY } from "@deadseed/shared";
import { expect, test } from "vitest";
import { outcomeOf } from "./outcome.ts";

const squad = (number: number) => ({ squad: number, points: 9, bases: 1, names: ["Ann"] });
const [alone, both] = [[squad(0)], [squad(0), squad(1)]];

test("with nobody to beat, time is up and nobody has won", () => {
  const ending = { winner: 0, yourSquad: 0, standings: alone, secondsLeft: 0 };
  expect(outcomeOf(ending).title).toBe("Time's up");
});

test("taking every base wins, even once everyone else has left", () => {
  const ending = { winner: 0, yourSquad: 0, standings: alone, secondsLeft: 200 };
  expect(outcomeOf(ending)).toEqual({
    title: "Your squad won!",
    reason: "Now you hold every base.",
  });
});

test("when time runs out you hear who was ahead", () => {
  const ending = { winner: 1, yourSquad: 0, standings: both, secondsLeft: 0 };
  expect(outcomeOf(ending)).toEqual({
    title: "Squad 2 won",
    reason: "Time ran out, and they were ahead.",
  });
  expect(outcomeOf({ ...ending, winner: 1, yourSquad: 1 }).title).toBe("Your squad won!");
  expect(outcomeOf({ ...ending, winner: NOBODY }).title).toBe("It's a draw");
});
