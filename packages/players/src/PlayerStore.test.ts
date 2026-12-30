import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { afterAll, describe, expect, test } from "vitest";
import { DynamoPlayerStore } from "./DynamoPlayerStore.ts";
import { FilePlayerStore } from "./FilePlayerStore.ts";
import type { PlayerStore } from "./PlayerStore.ts";

const folder = mkdtempSync(join(tmpdir(), "deadseed-players-test-"));
afterAll(() => rmSync(folder, { recursive: true }));

/** Does what DynamoDB would, for the few requests this makes. */
function fakeDynamo(): DynamoDBDocumentClient {
  const items = new Map<unknown, Record<string, unknown>>();
  const send = async (command: unknown): Promise<object> => {
    if (command instanceof GetCommand) return { Item: items.get(command.input.Key?.id) };
    if (!(command instanceof UpdateCommand)) throw new Error("Unknown request");
    const { ExpressionAttributeValues: values = {}, Key, UpdateExpression = "" } = command.input;
    const best = items.get(Key?.id)?.bestScore;
    if (command.input.ConditionExpression && Number(best ?? -1) >= Number(values[":score"])) {
      throw Object.assign(new Error(), { name: "ConditionalCheckFailedException" });
    }
    const item = { ...Key, ...items.get(Key?.id) } as Record<string, unknown>;
    if (UpdateExpression === "SET #name = :name") item.name = values[":name"];
    else if (UpdateExpression === "SET bestScore = :score") item.bestScore = values[":score"];
    else {
      for (const part of UpdateExpression.replace(/^ADD /, "").split(", ")) {
        const [name = "", value = ""] = part.split(" ");
        item[name] = Number(item[name] ?? 0) + Number(values[value]);
      }
    }
    items.set(Key?.id, item);
    return {};
  };
  return { send } as unknown as DynamoDBDocumentClient;
}

describe.each([
  { name: "in a folder", create: (): PlayerStore => new FilePlayerStore(folder) },
  {
    name: "in DynamoDB",
    create: (): PlayerStore => new DynamoPlayerStore({ client: fakeDynamo(), table: "players" }),
  },
])("players kept $name", ({ create }) => {
  test("start with nothing, then keep a name and stats that add up", async () => {
    const store = create();
    const nothing = { matches: 0, kills: 0, deaths: 0, secondsAlive: 0, bestScore: 0 };
    expect(await store.find("ann")).toEqual({ stats: nothing });
    await store.addStats("ann", { matches: 1, kills: 5, deaths: 2, secondsAlive: 60 });
    await store.setName("ann", "Ann");
    await store.addStats("ann", { matches: 0, kills: 3, deaths: 0, secondsAlive: 30 });
    for (const score of [300, 412, 90]) await store.saveScore("ann", score);
    await store.setName("../bob", "Bob");
    expect(await store.find("ann")).toEqual({
      name: "Ann",
      stats: { matches: 1, kills: 8, deaths: 2, secondsAlive: 90, bestScore: 412 },
    });
    expect(await store.find("../bob")).toEqual({ name: "Bob", stats: nothing });
  });
});
