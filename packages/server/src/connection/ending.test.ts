import { Phase } from "@deadseed/shared";
import { CloseReason } from "@deadseed/shared/messages";
import { expect, test, vi } from "vitest";
import { hostMatches, startMatch, wait } from "./testing.ts";

vi.mock("./limits.ts", async (original) => {
  const { limits } = await original<typeof import("./limits.ts")>();
  return { limits: { ...limits, resultsSeconds: 1 } };
});

hostMatches();

test("when a match ends its players can see who won, then it closes, once", async () => {
  const onOver = vi.fn();
  const match = await startMatch("map-3", { secondsLong: 1, onOver });
  const player = await match.joinAs("ann");
  await vi.waitUntil(() => player.state.phase === Phase.Over, { timeout: 3000 });
  expect(player.state).toMatchObject({ winner: 0, secondsLeft: 0 });
  // Their page might reload, but it is too late for anyone new.
  await expect(match.joinAs("bob")).rejects.toMatchObject({ code: CloseReason.Over });
  const again = await match.joinAs("ann");
  expect(match.idOf(again)).toBeTruthy();
  expect(onOver).not.toHaveBeenCalled();
  await wait(1500);
  expect(onOver).toHaveBeenCalledTimes(1);
}, 10_000);
