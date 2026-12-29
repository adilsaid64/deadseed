import { afterAll, expect, test, vi } from "vitest";
import { LobbyService } from "./LobbyService.ts";
import { MemoryLobbyStore } from "./LobbyStore.ts";
import { LocalMatchHost } from "./local/LocalMatchHost.ts";
import type { MatchHost } from "./MatchHost.ts";

const localHost = new LocalMatchHost(2);
afterAll(() => localHost.stopAll());

function lobbyOn(host: MatchHost): LobbyService {
  return new LobbyService({ host, store: new MemoryLobbyStore(), retryDelayMs: 1 });
}

function fakeHost(changes: Partial<MatchHost> = {}): MatchHost {
  return {
    start: async () => "match",
    state: async () => "ready",
    reach: async () => ({ address: "http://match.test", headers: { token: "t" }, protocols: [] }),
    ...changes,
  };
}

async function codeOf(lobby: LobbyService): Promise<string> {
  const reply = await lobby.create();
  if (reply.status !== "created") throw new Error(reply.status);
  return reply.code;
}

test("starts a real match, and lets two players into it", async () => {
  const lobby = lobbyOn(localHost);
  const code = await codeOf(lobby);
  expect((await lobby.join(code)).status).toBe("starting");
  await vi.waitUntil(async () => (await lobby.join(code)).status === "ready", { timeout: 15_000 });
  const reply = await lobby.join(code.toLowerCase());
  expect(reply).toMatchObject({ status: "ready", seat: { name: "match" } });
}, 20_000);

test("never starts more matches than the limit, even when everyone asks at once", async () => {
  const host = new LocalMatchHost(2);
  const lobby = lobbyOn(host);
  const replies = await Promise.all(Array.from({ length: 6 }, () => lobby.create()));
  host.stopAll();
  expect(replies.filter(({ status }) => status === "created")).toHaveLength(2);
  expect(replies.filter(({ status }) => status === "busy")).toHaveLength(4);
});

test("never gives two matches the same code", async () => {
  const store = new MemoryLobbyStore();
  const add = vi.spyOn(store, "add").mockResolvedValueOnce(false);
  const lobby = new LobbyService({ host: fakeHost(), store });
  const code = await codeOf(lobby);
  const [taken, used] = add.mock.calls.map(([saved]) => saved.code);
  expect(code).toBe(used);
  expect(code).not.toBe(taken);

  const first = { code: "AAAAA", matchId: "first", ticketSecret: "" };
  expect(await store.add(first)).toBe(true);
  expect(await store.add({ ...first, matchId: "second" })).toBe(false);
  expect(await store.find("AAAAA")).toEqual(first);
});

test("doesn't know made-up codes, or matches that are over", async () => {
  expect(await lobbyOn(fakeHost()).join("ZZZZZ")).toEqual({ status: "not-found" });
  const over = lobbyOn(fakeHost({ state: async () => "over" }));
  expect(await over.join(await codeOf(over))).toEqual({ status: "not-found" });
});

test("tries again when the match turns it away, with a fresh ticket each time", async () => {
  const lobby = lobbyOn(fakeHost());
  const code = await codeOf(lobby);
  const seat = { name: "match", sessionId: "s", roomId: "r", processId: "p" };
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("Rate limit exceeded", { status: 429 }))
    .mockRejectedValueOnce(new Error("Connection reset"))
    .mockResolvedValueOnce(Response.json(seat));
  expect(await lobby.join(code)).toMatchObject({ status: "ready", seat });
  const bodies = fetch.mock.calls.map(([, init]) => String(init?.body));
  expect(new Set(bodies).size).toBe(3);
  fetch.mockRestore();
});
