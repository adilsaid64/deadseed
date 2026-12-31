import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DynamoLobbyStore } from "./aws/DynamoLobbyStore.ts";
import { fakeDynamo } from "./aws/fakeDynamo.ts";
import type { Lobby, LobbyStore } from "./LobbyStore.ts";
import { MemoryLobbyStore } from "./local/MemoryLobbyStore.ts";

const LIFE_SECONDS = 60;

function dynamoStore(places: number): LobbyStore {
  return new DynamoLobbyStore({
    client: fakeDynamo(),
    table: "t",
    places,
    lifeSeconds: LIFE_SECONDS,
  });
}

const lobbyAt = (place: number, code = `CODE-${place}`): Lobby => ({
  code,
  place,
  askedAt: 1000,
  ticketSecret: "secret",
});

afterEach(() => void vi.useRealTimers());

describe.each([
  { name: "in memory", create: (places: number): LobbyStore => new MemoryLobbyStore(places) },
  { name: "in DynamoDB", create: dynamoStore },
])("lobbies kept $name", ({ create }) => {
  test("are found by their code, along with their match", async () => {
    const store = create(2);
    expect(store.places).toBe(2);
    expect(await store.add(lobbyAt(1))).toBe(true);
    expect(await store.find("CODE-1")).toMatchObject(lobbyAt(1));
    expect((await store.find("CODE-1"))?.matchId).toBeUndefined();
    await store.setMatch("CODE-1", "a-match");
    expect((await store.find("CODE-1"))?.matchId).toBe("a-match");
    expect(await store.find("CODE-2")).toBeUndefined();
  });

  test("never share a code or a place, even when lots of people ask at once", async () => {
    const store = create(3);
    const codes = ["A", "B", "C", "D"];
    const added = await Promise.all(codes.map((code) => store.add(lobbyAt(1, code))));
    expect(added.filter(Boolean)).toHaveLength(1);
    const [winner] = await store.list();
    expect(await store.add(lobbyAt(2, winner?.code))).toBe(false);
    expect(await store.add(lobbyAt(2))).toBe(true);
    expect(await store.list()).toHaveLength(2);
  });

  test("make room for others when removed, and can't be given a match after that", async () => {
    const store = create(1);
    await store.add(lobbyAt(1));
    await store.remove("CODE-1");
    await store.remove("CODE-1");
    expect(await store.find("CODE-1")).toBeUndefined();
    await expect(store.setMatch("CODE-1", "too-late")).rejects.toThrow();
    expect(await store.add(lobbyAt(1, "NEXT"))).toBe(true);
  });
});

test("lobbies in DynamoDB run out, even before it deletes them", async () => {
  vi.useFakeTimers();
  const store = dynamoStore(1);
  await store.add(lobbyAt(1));
  vi.advanceTimersByTime((LIFE_SECONDS + 2) * 1000);
  expect(await store.find("CODE-1")).toBeUndefined();
  expect(await store.list()).toEqual([]);
  expect(await store.add(lobbyAt(1, "NEXT"))).toBe(true);
});

test("DynamoDB being busy with someone else's change isn't a problem, but anything else is", async () => {
  const client = fakeDynamo();
  const store = new DynamoLobbyStore({ client, table: "t", places: 1, lifeSeconds: LIFE_SECONDS });
  const refuseWith = (Code: string): void => {
    const error = new TransactionCanceledException({
      message: Code,
      $metadata: {},
      CancellationReasons: [{ Code: "None" }, { Code }],
    });
    vi.spyOn(client, "send").mockRejectedValueOnce(error as never);
  };
  refuseWith("TransactionConflict");
  expect(await store.add(lobbyAt(1))).toBe(false);
  refuseWith("ThrottlingError");
  await expect(store.add(lobbyAt(1))).rejects.toThrow("ThrottlingError");
});
