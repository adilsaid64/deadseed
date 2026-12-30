import { afterAll, expect, test, vi } from "vitest";
import { LobbyService } from "./LobbyService.ts";
import { LocalMatchHost } from "./local/LocalMatchHost.ts";
import { MemoryLobbyStore } from "./local/MemoryLobbyStore.ts";
import type { MatchHost } from "./MatchHost.ts";

const localHost = new LocalMatchHost();
afterAll(() => localHost.stopAll());

function lobbyOn(host: MatchHost, store = new MemoryLobbyStore(2)): LobbyService {
  return new LobbyService({ host, store, retryDelayMs: 1 });
}

function fakeHost(changes: Partial<MatchHost> = {}): MatchHost {
  return {
    start: async () => "match",
    stop: async () => {},
    state: async () => "ready",
    reach: async () => ({ address: "http://match.test", headers: { token: "t" }, protocols: [] }),
    ...changes,
  };
}

const ann = { account: "ann", name: "Ann" };
let strangers = 0;
/** An account nobody has used yet. */
const someone = (): string => `someone-${strangers++}`;

async function codeOf(lobby: LobbyService): Promise<string> {
  const reply = await lobby.create(someone());
  if (reply.status !== "created") throw new Error(reply.status);
  return reply.code;
}

test("starts a real match, and lets two players into it", async () => {
  const lobby = lobbyOn(localHost);
  const code = await codeOf(lobby);
  expect((await lobby.join(code, ann)).status).toBe("starting");
  await vi.waitUntil(async () => (await lobby.join(code, ann)).status === "ready", {
    timeout: 15_000,
  });
  const reply = await lobby.join(code.toLowerCase(), { account: "bob", name: "Bob" });
  expect(reply).toMatchObject({ status: "ready", seat: { name: "match" } });
}, 20_000);

test("never starts more matches than the limit, even when everyone asks at once", async () => {
  const start = vi.fn(async () => "match");
  const lobby = lobbyOn(fakeHost({ start }));
  const replies = await Promise.all(Array.from({ length: 6 }, () => lobby.create(someone())));
  expect(replies.filter(({ status }) => status === "created")).toHaveLength(2);
  expect(replies.filter(({ status }) => status === "busy")).toHaveLength(4);
  expect(start).toHaveBeenCalledTimes(2);
});

test("gives a player one match at a time, and tells them its code", async () => {
  const state = vi.fn<MatchHost["state"]>(async () => "ready");
  const lobby = lobbyOn(fakeHost({ state }));
  const first = await lobby.create("ann");
  if (first.status !== "created") throw new Error(first.status);
  expect(await lobby.create("ann")).toEqual({ status: "has-one", code: first.code });
  state.mockResolvedValue("over");
  expect((await lobby.create("ann")).status).toBe("created");
});

test("gives a finished match's place to someone new", async () => {
  const state = vi.fn<MatchHost["state"]>(async () => "ready");
  const lobby = lobbyOn(fakeHost({ state }));
  await lobby.create(someone());
  await lobby.create(someone());
  expect((await lobby.create(someone())).status).toBe("busy");
  state.mockResolvedValueOnce("over");
  expect((await lobby.create(someone())).status).toBe("created");
  expect((await lobby.create(someone())).status).toBe("busy");
});

test("a match that fails to start doesn't use up a place", async () => {
  const start = vi.fn(async () => "match").mockRejectedValue(new Error("Not today"));
  const lobby = lobbyOn(fakeHost({ start }), new MemoryLobbyStore(1));
  await expect(lobby.create("ann")).rejects.toThrow("Not today");
  start.mockResolvedValue("match");
  expect((await lobby.create("ann")).status).toBe("created");
});

test("a match whose lobby can't be saved is stopped before its place is given away", async () => {
  const steps: string[] = [];
  const store = new MemoryLobbyStore(1);
  vi.spyOn(store, "setMatch").mockRejectedValueOnce(new Error("Not saved"));
  const remove = store.remove.bind(store);
  vi.spyOn(store, "remove").mockImplementation(async (code) => {
    steps.push("free the place");
    await remove(code);
  });
  const stop = async (matchId: string): Promise<void> => void steps.push(`stop ${matchId}`);
  const lobby = lobbyOn(fakeHost({ stop }), store);
  await expect(lobby.create("ann")).rejects.toThrow("Not saved");
  expect(steps).toEqual(["stop match", "free the place"]);
  expect((await lobby.create("ann")).status).toBe("created");
});

test("tries another code when one is taken", async () => {
  const store = new MemoryLobbyStore(2);
  const add = vi.spyOn(store, "add").mockResolvedValueOnce({ status: "code-taken" });
  const code = await codeOf(lobbyOn(fakeHost(), store));
  const [taken, used] = add.mock.calls.map(([saved]) => saved.code);
  expect(code).toBe(used);
  expect(code).not.toBe(taken);
});

test("doesn't know made-up codes, or matches that are over", async () => {
  expect(await lobbyOn(fakeHost()).join("ZZZZZ", ann)).toEqual({ status: "not-found" });
  const over = lobbyOn(fakeHost({ state: async () => "over" }));
  expect(await over.join(await codeOf(over), ann)).toEqual({ status: "not-found" });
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
  expect(await lobby.join(code, ann)).toMatchObject({ status: "ready", seat });
  const bodies = fetch.mock.calls.map(([, init]) => String(init?.body));
  expect(new Set(bodies).size).toBe(3);
  for (const body of bodies) {
    const [contents = ""] = (JSON.parse(body) as { ticket: string }).ticket.split(".");
    expect(JSON.parse(Buffer.from(contents, "base64url").toString())).toMatchObject(ann);
  }
  fetch.mockRestore();
});
