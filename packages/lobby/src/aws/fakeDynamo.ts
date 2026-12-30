import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import {
  BatchGetCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

type Item = Record<string, unknown>;

/** For tests. Does what DynamoDB would, for the few requests the lobby makes. */
export function fakeDynamo(): DynamoDBDocumentClient {
  const items = new Map<unknown, Item>();

  const conditions: Record<string, (item: Item | undefined, values: Item) => boolean> = {
    "attribute_not_exists(id) OR expiresAt < :now": (item, values) =>
      !item || Number(item.expiresAt) < Number(values[":now"]),
    "attribute_exists(id)": (item) => item !== undefined,
    "code = :code": (item, values) => item?.code === values[":code"],
  };
  const passes = (expression = "", item: Item | undefined, values: Item = {}): boolean => {
    const condition = conditions[expression];
    if (!condition) throw new Error(`Unknown condition: ${expression}`);
    return condition(item, values);
  };

  function transact({ input }: TransactWriteCommand): object {
    const reasons = (input.TransactItems ?? []).map(({ Put, Delete }) => {
      const change = Put ?? Delete;
      const item = items.get(Put?.Item?.id ?? Delete?.Key?.id);
      const passed = passes(change?.ConditionExpression, item, change?.ExpressionAttributeValues);
      if (passed) return { Code: "None" };
      // Like the real one, errors hold DynamoDB's own format instead of plain values.
      return { Code: "ConditionalCheckFailed", Item: { code: { S: String(item?.code) } } };
    });
    if (reasons.some(({ Code }) => Code !== "None")) {
      throw new TransactionCanceledException({
        message: "Cancelled",
        $metadata: {},
        CancellationReasons: reasons,
      });
    }
    for (const { Put, Delete } of input.TransactItems ?? []) {
      if (Put?.Item) items.set(Put.Item.id, Put.Item);
      if (Delete?.Key) items.delete(Delete.Key.id);
    }
    return {};
  }

  async function send(command: unknown): Promise<object> {
    if (command instanceof TransactWriteCommand) return transact(command);
    if (command instanceof GetCommand) return { Item: items.get(command.input.Key?.id) };
    if (command instanceof BatchGetCommand) {
      const Responses = Object.entries(command.input.RequestItems ?? {}).map(
        ([table, { Keys }]) => [table, (Keys ?? []).flatMap(({ id }) => items.get(id) ?? [])],
      );
      return { Responses: Object.fromEntries(Responses) };
    }
    if (command instanceof UpdateCommand) {
      const { ConditionExpression, ExpressionAttributeValues, Key } = command.input;
      const item = items.get(Key?.id);
      if (!passes(ConditionExpression, item)) throw new Error("Condition failed");
      items.set(Key?.id, { ...item, matchId: ExpressionAttributeValues?.[":matchId"] });
      return {};
    }
    throw new Error("Unknown request");
  }

  return { send } as unknown as DynamoDBDocumentClient;
}
