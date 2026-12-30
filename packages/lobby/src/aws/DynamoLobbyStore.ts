import { type CancellationReason, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import {
  BatchGetCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { AddResult, Lobby, LobbyStore } from "../LobbyStore.ts";

interface Settings {
  readonly client: DynamoDBDocumentClient;
  readonly table: string;
  readonly mostLobbies: number;
  /** Lobbies are forgotten after this, by when their match has certainly been shut down. */
  readonly lifeSeconds: number;
}

/** A lobby as saved. It also remembers which numbered place it took. */
interface SavedLobby extends Lobby {
  readonly place: number;
  readonly expiresAt: number;
}

type Changes = NonNullable<TransactWriteCommandInput["TransactItems"]>;

const lobbyId = (code: string): string => `lobby#${code}`;
const placeId = (place: number): string => `place#${place}`;
const ownerId = (owner: string): string => `owner#${owner}`;

/** DynamoDB can take up to two days to delete expired items, so they are treated as gone at once. */
const IS_FREE = "attribute_not_exists(id) OR expiresAt < :now";
const FAILED_CHECK = "ConditionalCheckFailed";
const TRIES = 5;
const RETRY_MS = 50;

/**
 * Each lobby is saved with two claims: one on a numbered place, and one on its owner. DynamoDB saves
 * all three or none, so there can never be more lobbies than places, or two for one owner.
 */
export class DynamoLobbyStore implements LobbyStore {
  readonly #settings: Settings;

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  async add(lobby: Lobby): Promise<AddResult> {
    if (!lobby.owner) throw new Error("A lobby on AWS needs an owner");
    for (let place = 1; place <= this.#settings.mostLobbies; place++) {
      const result = await this.#addAt(place, lobby, lobby.owner);
      if (result !== "place-taken") return result;
    }
    return { status: "busy" };
  }

  async #addAt(place: number, lobby: Lobby, owner: string): Promise<AddResult | "place-taken"> {
    const claims = this.#claimsOn(place, lobby, owner);
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const reasons = await this.#saveAll(claims);
      if (!reasons) return { status: "added" };
      const refusal = refusalFrom(reasons);
      if (refusal) return refusal;
      // Someone else was changing the same items at the same moment.
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS * attempt * Math.random()));
    }
    throw new Error("Too many people were creating lobbies at once");
  }

  /** In the order that `refusalFrom` reads the answers. */
  #claimsOn(place: number, lobby: Lobby, owner: string): Changes {
    const { lifeSeconds, table } = this.#settings;
    const { code } = lobby;
    const now = secondsNow();
    const putIfFree = (id: string, item: object) => ({
      Put: {
        TableName: table,
        Item: { ...item, id, expiresAt: now + lifeSeconds },
        ConditionExpression: IS_FREE,
        ExpressionAttributeValues: { ":now": now },
        ReturnValuesOnConditionCheckFailure: "ALL_OLD" as const,
      },
    });
    return [
      putIfFree(lobbyId(code), { ...lobby, place }),
      putIfFree(ownerId(owner), { code }),
      putIfFree(placeId(place), { code }),
    ];
  }

  /** Makes every change or none of them. If none, returns what was wrong with each. */
  async #saveAll(changes: Changes): Promise<readonly CancellationReason[] | undefined> {
    try {
      await this.#settings.client.send(new TransactWriteCommand({ TransactItems: changes }));
      return undefined;
    } catch (error) {
      if (!(error instanceof TransactionCanceledException)) throw error;
      return error.CancellationReasons ?? [];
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
    const { client, mostLobbies, table } = this.#settings;
    const Keys = Array.from({ length: mostLobbies }, (_, index) => ({ id: placeId(index + 1) }));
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
    if (!lobby?.owner) return;
    const ids = [lobbyId(code), ownerId(lobby.owner), placeId(lobby.place)];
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

/** Nothing if the claims only clashed with someone else's, and are worth trying again. */
function refusalFrom([forCode, forOwner, forPlace]: readonly CancellationReason[]):
  | AddResult
  | "place-taken"
  | undefined {
  if (forCode?.Code === FAILED_CHECK) return { status: "code-taken" };
  if (forOwner?.Code === FAILED_CHECK) {
    // Errors skip the conversion that makes other replies plain values.
    return { status: "has-one", code: forOwner.Item?.code?.S ?? "" };
  }
  if (forPlace?.Code === FAILED_CHECK) return "place-taken";
  return undefined;
}

function secondsNow(): number {
  return Math.floor(Date.now() / 1000);
}

function isCurrent({ expiresAt }: SavedLobby): boolean {
  return expiresAt >= secondsNow();
}
