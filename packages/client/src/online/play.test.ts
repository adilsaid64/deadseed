import { beforeEach, expect, test, vi } from "vitest";
import { connectToMatch, type MatchConnection } from "./connect.ts";
import { findMatch, NoWayIn } from "./lobby.ts";
import { joinAnyMatch } from "./play.ts";

vi.mock("./connect.ts", () => ({ connectToMatch: vi.fn() }));
vi.mock("./lobby.ts", async (original) => ({
  ...(await original<typeof import("./lobby.ts")>()),
  findMatch: vi.fn(),
}));

const room = {} as MatchConnection;
const find = vi.mocked(findMatch);
const connect = vi.mocked(connectToMatch);

/** Presses Play, and notes each time it is told whether to wait. */
function press(first?: string) {
  const giveUp = new AbortController();
  const waits: boolean[] = [];
  const onWaiting = (isWaiting: boolean): void => void waits.push(isWaiting);
  return { giveUp, waits, joined: joinAnyMatch({ first, signal: giveUp.signal, onWaiting }) };
}

beforeEach(() => {
  vi.useFakeTimers();
  find.mockReset();
  connect.mockReset().mockResolvedValue(room);
  return () => void vi.useRealTimers();
});

test("a friend's match comes first, but any other will do if there is no way in", async () => {
  find.mockResolvedValue("OTHER");
  expect(await press("FRNDS").joined).toEqual({ code: "FRNDS", room });
  expect(find).not.toHaveBeenCalled();
  connect.mockRejectedValueOnce(new NoWayIn("That match is full."));
  expect(await press("FRNDS").joined).toEqual({ code: "OTHER", room });
});

test("it keeps looking while every match is full, or one fills up first", async () => {
  find.mockResolvedValueOnce(undefined).mockResolvedValue("ABCDE");
  connect.mockRejectedValueOnce(new NoWayIn("That match is full."));
  const { joined, waits } = press();
  await vi.runAllTimersAsync();
  expect(await joined).toEqual({ code: "ABCDE", room });
  expect(find).toHaveBeenCalledTimes(3);
  expect(waits).toEqual([true, false, false]);
});

test("changing your mind stops it at once, even if a match turns up at that moment", async () => {
  find.mockResolvedValueOnce(undefined);
  const waiting = press();
  await vi.advanceTimersByTimeAsync(1000);
  waiting.giveUp.abort();
  expect(await waiting.joined).toBeUndefined();
  expect(find).toHaveBeenCalledTimes(1);

  find.mockResolvedValue("ABCDE");
  const late = press();
  late.giveUp.abort();
  expect(await late.joined).toBeUndefined();
  expect(connect).not.toHaveBeenCalled();
});

test("any other problem is passed on", async () => {
  find.mockRejectedValue(new Error("No connection"));
  await expect(press().joined).rejects.toThrow("No connection");
});
