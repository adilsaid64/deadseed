import { expect, test } from "vitest";
import { readName } from "./lobby.ts";

test("names are tidied, and odd ones refused", () => {
  expect(readName("  Mad   Max ")).toBe("Mad Max");
  expect(readName("Zoë_99")).toBe("Zoë_99");
  expect(readName("अमित")).toBe("अमित");
  for (const refused of [
    "",
    " a ",
    "x".repeat(17),
    "<b>hi</b>",
    "a\u202Eb",
    "👍👍",
    7,
    undefined,
  ]) {
    expect(readName(refused), String(refused)).toBeUndefined();
  }
});
