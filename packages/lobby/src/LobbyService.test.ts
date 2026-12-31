import { VACANCY_PATH, type Vacancy } from "@deadseed/server/vacancy";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import { LobbyService } from "./LobbyService.ts";
import type { LobbyStore } from "./LobbyStore.ts";
import { LocalMatchHost } from "./local/LocalMatchHost.ts";
import { MemoryLobbyStore } from "./local/MemoryLobbyStore.ts";
import type { MatchHost } from "./MatchHost.ts";

const localHost = new LocalMatchHost();
afterAll(() => localHost.stopAll());
afterEach(() => void vi.useRealTimers());

function lobbyOn(host: MatchHost, store: LobbyStore = new MemoryLobbyStore(2)): LobbyService {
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

/** Matches called m-1, m-2 and so on, which say what the test wants them to. */
function manyMatches(places = 3) {
  const vacancies = new Map<string, Vacancy | "starting" | "over" | "silent">();
  const store = new MemoryLobbyStore(places);
  let started = 0;
  const start = vi.fn(async () => {
    const id = `m-${++started}`;
    vacancies.set(id, "starting");
    return id;
  });
  const host = fakeHost({
    start,
    state: async (id) => {
      const now = vacancies.get(id);
      return now === "starting" || now === "over" ? now : "ready";
    },
    reach: async (id) => ({ address: `http://${id}.test`, headers: {}, protocols: [] }),
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(async (address) => {
    const vacancy = vacancies.get(new URL(String(address)).hostname.replace(".test", ""));
    return typeof vacancy === "object"
      ? Response.json(vacancy)
      : new Response(null, { status: 503 });
  });
  return { lobby: lobbyOn(host, store), store, start, vacancies };
}

const FULL = { isOpen: false, players: 12 };
const ann = { account: "ann", name: "Ann" };

async function codeOf(lobby: LobbyService): Promise<string> {
  const reply = await lobby.findMatch();
  if (reply.status !== "found") throw new Error(reply.status);
  return reply.code;
}

test("starts a real match, and sends the next person to it", async () => {
  const lobby = lobbyOn(localHost);
  const code = await codeOf(lobby);
  expect((await lobby.join(code, ann)).status).toBe("starting");
  await vi.waitUntil(async () => (await lobby.join(code, ann)).status === "ready", {
    timeout: 15_000,
  });
  expect(await codeOf(lobby)).toBe(code);
  const reply = await lobby.join(code.toLowerCase(), { account: "bob", name: "Bob" });
  if (reply.status !== "ready") throw new Error(reply.status);
  expect(reply.seat.name).toBe("match");
  const vacancy = await (await fetch(`${reply.address}${VACANCY_PATH}`)).json();
  expect(vacancy).toEqual({ isOpen: true, players: 0 });
}, 20_000);

test("everyone who asks at the same moment ends up in the same match", async () => {
  const { lobby, start } = manyMatches();
  const codes = await Promise.all(Array.from({ length: 10 }, () => codeOf(lobby)));
  expect(new Set(codes).size).toBe(1);
  expect(start).toHaveBeenCalledTimes(1);
});

test("picks the fullest match with room, and starts another only when there is none", async () => {
  const { lobby, vacancies } = manyMatches();
  const first = await codeOf(lobby);
  vacancies.set("m-1", FULL);
  const second = await codeOf(lobby);
  expect(second).not.toBe(first);
  vacancies.set("m-2", { isOpen: true, players: 2 });
  expect(await codeOf(lobby)).toBe(second);
  vacancies.set("m-1", { isOpen: true, players: 11 });
  expect(await codeOf(lobby)).toBe(first);
  // About to end, so it isn't worth joining.
  vacancies.set("m-1", { isOpen: false, players: 5 });
  expect(await codeOf(lobby)).toBe(second);
});

test("never starts more matches than the limit, and reuses the places of finished ones", async () => {
  const { lobby, start, vacancies } = manyMatches(2);
  for (const id of ["m-1", "m-2"]) {
    await codeOf(lobby);
    vacancies.set(id, FULL);
  }
  const replies = await Promise.all(Array.from({ length: 6 }, () => lobby.findMatch()));
  expect(replies).toEqual(replies.map(() => ({ status: "busy" })));
  expect(start).toHaveBeenCalledTimes(2);
  vacancies.set("m-1", "over");
  await codeOf(lobby);
  expect(start).toHaveBeenCalledTimes(3);
});

test("stops sending people to a match that never got going", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const { lobby, store, vacancies } = manyMatches();
  // The lobby was cut off before it could say which match this is for.
  await store.add({ code: "LOST1", place: 1, askedAt: Date.now(), ticketSecret: "secret" });
  expect(await codeOf(lobby)).toBe("LOST1");
  vi.advanceTimersByTime(61_000);
  const stuck = await codeOf(lobby);
  expect(stuck).not.toBe("LOST1");
  expect(await store.find("LOST1")).toBeUndefined();

  vacancies.set("m-1", "silent");
  expect(await codeOf(lobby)).toBe(stuck);
  vi.advanceTimersByTime(61_000);
  expect(await codeOf(lobby)).not.toBe(stuck);
  // AWS might still be running it, so it keeps its place.
  expect(await store.list()).toHaveLength(2);
});

test("a match that fails to start doesn't use up a place", async () => {
  const start = vi.fn(async () => "match").mockRejectedValue(new Error("Not today"));
  const lobby = lobbyOn(fakeHost({ start }), new MemoryLobbyStore(1));
  await expect(lobby.findMatch()).rejects.toThrow("Not today");
  start.mockResolvedValue("match");
  expect((await lobby.findMatch()).status).toBe("found");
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
  await expect(lobby.findMatch()).rejects.toThrow("Not saved");
  expect(steps).toEqual(["stop match", "free the place"]);
  expect((await lobby.findMatch()).status).toBe("found");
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
