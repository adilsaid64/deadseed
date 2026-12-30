import { expect, test } from "vitest";
import { inWords } from "./duration.ts";

test("lengths of time are short and easy to read", () => {
  expect([0, 59, 60, 61, 3599, 3600, 90_000, 442_100].map(inWords)).toEqual([
    "0s",
    "59s",
    "1m 0s",
    "1m 1s",
    "59m 59s",
    "1h 0m",
    "25h 0m",
    "122h",
  ]);
});
