import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import {
  BatchGetCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { Lobby, LobbyStore } from "../LobbyStore.ts";

interface Settings {
  readonly client: DynamoDBDocumentClient;
  readonly table: string;
  readonly places: number;
  /** Lobbies are forgotten after this, by when their match has certainly been shut down. */
  readonly lifeSeconds: number;
}

interface SavedLobby extends Lobby {
  readonly expiresAt: number;
}

type Changes = NonNullable<TransactWriteCommandInput["TransactItems"]>;

const lobbyId = (code: string): string => `lobby#${code}`;
const placeId = (place: number): string => `place#${place}`;

/** DynamoDB can take up to two days to delete expired items, so they are treated as gone at once. */
const IS_FREE = "attribute_not_exists(id) OR expiresAt < :now";
/** What DynamoDB says of each change when another got there first. "None" means that one was fine. */
const BEATEN = new Set(["None", "ConditionalCheckFailed", "TransactionConflict"]);

/**
 * Each lobby is saved along with a claim on its place. DynamoDB saves both or neither, so there can
 * never be more lobbies than places.
 */
export class DynamoLobbyStore implements LobbyStore {
  readonly #settings: Settings;

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  get places(): number {
    return this.#settings.places;
  }

  async add(lobby: Lobby): Promise<boolean> {
    const { lifeSeconds, table } = this.#settings;
    const { code, place } = lobby;
    const now = secondsNow();
    const putIfFree = (id: string, item: object) => ({
      Put: {
        TableName: table,
        Item: { ...item, id, expiresAt: now + lifeSeconds },
        ConditionExpression: IS_FREE,
        ExpressionAttributeValues: { ":now": now },
      },
    });
    return this.#saveAll([putIfFree(lobbyId(code), lobby), putIfFree(placeId(place), { code })]);
  }

  /** Makes every change or none of them. Returns whether it did, or if someone else got there first. */
  async #saveAll(changes: Changes): Promise<boolean> {
    try {
      await this.#settings.client.send(new TransactWriteCommand({ TransactItems: changes }));
      return true;
    } catch (error) {
      if (error instanceof TransactionCanceledException && wasBeaten(error)) return false;
      throw error;
    }
  }

  async setMatch(code: string, matchId: string): Promise<void> {
    const { client, table } = this.#settings;
    await client.send(
      new UpdateCommand({
        TableName: table,
        Key: { id: lobbyId(code) },
        UpdateExpression: "SET matchId = :matchId",
        ConditionExpression: "attribute_exists(id)",
        ExpressionAttributeValues: { ":matchId": matchId },
      }),
    );
  }

  async find(code: string): Promise<Lobby | undefined> {
    return this.#findSaved(code);
  }

  async #findSaved(code: string): Promise<SavedLobby | undefined> {
    const { client, table } = this.#settings;
    const { Item } = await client.send(
      new GetCommand({ TableName: table, Key: { id: lobbyId(code) }, ConsistentRead: true }),
    );
    return Item && isCurrent(Item as SavedLobby) ? (Item as SavedLobby) : undefined;
  }

  async list(): Promise<readonly Lobby[]> {
    const { client, places, table } = this.#settings;
    const Keys = Array.from({ length: places }, (_, index) => ({ id: placeId(index + 1) }));
    const { Responses } = await client.send(
      new BatchGetCommand({ RequestItems: { [table]: { Keys, ConsistentRead: true } } }),
    );
    const claims = (Responses?.[table] ?? []) as { code: string }[];
    const lobbies = await Promise.all(claims.map(({ code }) => this.find(code)));
    return lobbies.filter((lobby) => lobby !== undefined);
  }

  async remove(code: string): Promise<void> {
    const { table } = this.#settings;
    const lobby = await this.#findSaved(code);
    if (!lobby) return;
    const ids = [lobbyId(code), placeId(lobby.place)];
    // Refused if someone else has just removed it, as its place may already belong to a new lobby.
    await this.#saveAll(
      ids.map((id) => ({
        Delete: {
          TableName: table,
          Key: { id },
          ConditionExpression: "code = :code",
          ExpressionAttributeValues: { ":code": code },
        },
      })),
    );
  }
}

/** Whether every reason for refusing was someone else's change, and not a problem of our own. */
function wasBeaten({ CancellationReasons = [] }: TransactionCanceledException): boolean {
  return CancellationReasons.every(({ Code = "None" }) => BEATEN.has(Code));
}

function secondsNow(): number {
  return Math.floor(Date.now() / 1000);
}

function isCurrent({ expiresAt }: SavedLobby): boolean {
  return expiresAt >= secondsNow();
}
