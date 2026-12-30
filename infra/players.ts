export type PlayersTable = sst.aws.Dynamo;

/** One item for each player, by their Cognito id: the name they picked, and their stats. */
export function createPlayersTable(): PlayersTable {
  return new sst.aws.Dynamo("PlayerProfiles", {
    fields: { id: "string" },
    primaryIndex: { hashKey: "id" },
    deletionProtection: $app.protect,
  });
}
