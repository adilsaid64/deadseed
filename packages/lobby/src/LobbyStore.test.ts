import { afterEach, describe, expect, test, vi } from "vitest";
import { DynamoLobbyStore } from "./aws/DynamoLobbyStore.ts";
import { fakeDynamo } from "./aws/fakeDynamo.ts";
import type { Lobby, LobbyStore } from "./LobbyStore.ts";
import { MemoryLobbyStore } from "./local/MemoryLobbyStore.ts";

const LIFE_SECONDS = 60;

function dynamoStore(mostLobbies: number): LobbyStore {
  const client = fakeDynamo();
  return new DynamoLobbyStore({ client, table: "t", mostLobbies, lifeSeconds: LIFE_SECONDS });
}

const lobbyFor = (owner: string, code = `CODE-${owner}`): Lobby => ({
  code,
  owner,
  ticketSecret: "secret",
});

afterEach(() => void vi.useRealTimers());

describe.each([
  { name: "in memory", create: (most: number): LobbyStore => new MemoryLobbyStore(most) },
  { name: "in DynamoDB", create: dynamoStore },
])("lobbies kept $name", ({ create }) => {
  test("are found by their code, along with their match", async () => {
    const store = create(2);
    expect(await store.add(lobbyFor("ann"))).toEqual({ status: "added" });
    expect(await store.find("CODE-ann")).toMatchObject(lobbyFor("ann"));
    expect((await store.find("CODE-ann"))?.matchId).toBeUndefined();
    await store.setMatch("CODE-ann", "a-match");
    expect((await store.find("CODE-ann"))?.matchId).toBe("a-match");
    expect(await store.find("CODE-bob")).toBeUndefined();
  });

  test("never share a code", async () => {
    const store = create(2);
    await store.add(lobbyFor("ann", "SAME"));
    expect(await store.add(lobbyFor("bob", "SAME"))).toEqual({ status: "code-taken" });
    expect((await store.find("SAME"))?.owner).toBe("ann");
  });

  test("are limited to one for each owner", async () => {
    const store = create(5);
    const codes = ["A", "B", "C", "D"];
    const results = await Promise.all(codes.map((code) => store.add(lobbyFor("ann", code))));
    expect(results.filter(({ status }) => status === "added")).toHaveLength(1);
    const [kept] = await store.list();
    expect(await store.add(lobbyFor("ann", "E"))).toEqual({ status: "has-one", code: kept?.code });
  });

  test("are limited in number, even when lots of people ask at once", async () => {
    const store = create(3);
    const owners = Array.from({ length: 10 }, (_, index) => `player-${index}`);
    const results = await Promise.all(owners.map((owner) => store.add(lobbyFor(owner))));
    expect(results.filter(({ status }) => status === "added")).toHaveLength(3);
    expect(results.filter(({ status }) => status === "busy")).toHaveLength(7);
    expect(await store.list()).toHaveLength(3);
  });

  test("make room for others when removed", async () => {
    const store = create(1);
    await store.add(lobbyFor("ann"));
    await store.remove("CODE-ann");
    await store.remove("CODE-ann");
    expect(await store.find("CODE-ann")).toBeUndefined();
    expect(await store.add(lobbyFor("bob"))).toEqual({ status: "added" });
    expect(await store.add(lobbyFor("ann"))).toEqual({ status: "busy" });
  });
});

test("lobbies in DynamoDB run out, even before it deletes them", async () => {
  vi.useFakeTimers();
  const store = dynamoStore(1);
  await store.add(lobbyFor("ann"));
  vi.advanceTimersByTime((LIFE_SECONDS + 2) * 1000);
  expect(await store.find("CODE-ann")).toBeUndefined();
  expect(await store.add(lobbyFor("ann", "NEXT"))).toEqual({ status: "added" });
});
