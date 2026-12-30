import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { LambdaMicrovmsClient, TerminateMicrovmCommand } from "@aws-sdk/client-lambda-microvms";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamoPlayerStore } from "@deadseed/players/dynamo";
import { ports } from "../hosting/ports.ts";
import { startServer } from "../startServer.ts";

// Checked at startup, so a mistake stops the deploy instead of losing stats later.
const table = process.env.PLAYERS_TABLE;
if (!table) throw new Error("PLAYERS_TABLE isn't set");

await startServer({
  gamePort: ports.game,
  lifecyclePort: ports.lifecycle,
  openPlayers: () =>
    new DynamoPlayerStore({ client: DynamoDBDocumentClient.from(new DynamoDBClient()), table }),
  // AWS charges until a MicroVM is shut down, so the match does that as soon as it is over.
  async shutDownHost(matchId) {
    await new LambdaMicrovmsClient().send(
      new TerminateMicrovmCommand({ microvmIdentifier: matchId }),
    );
  },
});
