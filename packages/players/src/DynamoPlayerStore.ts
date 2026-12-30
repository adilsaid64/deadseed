import { type DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { PlayerProfile, StatsGained } from "@deadseed/shared/lobby";
import { type PlayerStore, profileFrom } from "./PlayerStore.ts";

interface Settings {
  readonly client: DynamoDBDocumentClient;
  readonly table: string;
}

/** Holds one item for each account. Matches may only change the stats: see `infra/matchServer.ts`. */
export class DynamoPlayerStore implements PlayerStore {
  readonly #settings: Settings;

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  async find(account: string): Promise<PlayerProfile> {
    const { client, table } = this.#settings;
    const { Item } = await client.send(
      new GetCommand({ TableName: table, Key: { id: account }, ConsistentRead: true }),
    );
    return profileFrom(Item);
  }

  async setName(account: string, name: string): Promise<void> {
    const { client, table } = this.#settings;
    await client.send(
      new UpdateCommand({
        TableName: table,
        Key: { id: account },
        UpdateExpression: "SET #name = :name",
        // DynamoDB keeps the word "name" for itself.
        ExpressionAttributeNames: { "#name": "name" },
        ExpressionAttributeValues: { ":name": name },
      }),
    );
  }

  /** DynamoDB does the adding, so two matches saving at once never lose anything. */
  async addStats(account: string, gained: StatsGained): Promise<void> {
    const { client, table } = this.#settings;
    const { matches, kills, deaths, secondsAlive } = gained;
    await client.send(
      new UpdateCommand({
        TableName: table,
        Key: { id: account },
        UpdateExpression:
          "ADD matches :matches, kills :kills, deaths :deaths, secondsAlive :secondsAlive",
        ExpressionAttributeValues: {
          ":matches": matches,
          ":kills": kills,
          ":deaths": deaths,
          ":secondsAlive": secondsAlive,
        },
      }),
    );
  }

  /** DynamoDB does the comparing too, so an older match can't undo a better score. */
  async saveScore(account: string, score: number): Promise<void> {
    const { client, table } = this.#settings;
    const update = new UpdateCommand({
      TableName: table,
      Key: { id: account },
      UpdateExpression: "SET bestScore = :score",
      ConditionExpression: "attribute_not_exists(bestScore) OR bestScore < :score",
      ExpressionAttributeValues: { ":score": score },
    });
    try {
      await client.send(update);
    } catch (error) {
      const isNoBetter = error instanceof Error && error.name === "ConditionalCheckFailedException";
      if (!isNoBetter) throw error;
    }
  }
}
