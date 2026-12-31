import { beforeEach, expect, test, vi } from "vitest";
import { type Cognito, type Passes, Refusal } from "./Cognito.ts";
import { Session } from "./Session.ts";

const passes = (access: string, secondsLeft: number): Passes => ({
  access,
  refresh: "refresh",
  expiresAt: Date.now() + secondsLeft * 1000,
});

function startSession(renew: () => Promise<Passes>) {
  const cognito = { renew: vi.fn(renew), revoke: vi.fn(async () => {}) };
  return { cognito, session: new Session(cognito as unknown as Cognito) };
}

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    removeItem: (key: string) => kept.delete(key),
  });
});

test("a pass is used until just before it runs out, then renewed once for everyone", async () => {
  const { cognito, session } = startSession(async () => passes("new", 3600));
  expect(await session.passes()).toBeUndefined();
  session.start(passes("old", 3600));
  expect((await session.passes())?.access).toBe("old");
  session.start(passes("old", 10));
  const both = await Promise.all([session.passes(), session.passes()]);
  expect(both.map((each) => each?.access)).toEqual(["new", "new"]);
  expect(cognito.renew).toHaveBeenCalledTimes(1);
  expect((await session.passes())?.access).toBe("new");
});

test("being refused signs you out, but not losing your connection or being asked to wait", async () => {
  let problem: Error = new TypeError("Failed to fetch");
  const { session } = startSession(() => Promise.reject(problem));
  session.start(passes("old", 0));
  await expect(session.passes()).rejects.toThrow("Failed to fetch");
  problem = new Refusal("TooManyRequestsException");
  await expect(session.passes()).rejects.toThrow("TooManyRequestsException");
  problem = new Refusal("NotAuthorizedException");
  expect(await session.passes()).toBeUndefined();
  problem = new Error("It should not have asked again");
  expect(await session.passes()).toBeUndefined();
});

test("signing out while a pass is being renewed still signs you out", async () => {
  const { session } = startSession(async () => passes("new", 3600));
  session.start(passes("old", 0));
  const renewing = session.passes();
  await session.end();
  expect(await renewing).toBeUndefined();
  expect(await session.passes()).toBeUndefined();
});

test("signing out works without a connection, and nonsense counts as signed out", async () => {
  const { cognito, session } = startSession(async () => passes("new", 3600));
  cognito.revoke.mockRejectedValue(new TypeError("Failed to fetch"));
  session.start(passes("old", 3600));
  await session.end();
  expect(cognito.revoke).toHaveBeenCalledTimes(1);
  expect(await session.passes()).toBeUndefined();
  localStorage.setItem("passes", "{nonsense");
  expect(await session.passes()).toBeUndefined();
});
