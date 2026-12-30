import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { LambdaMicrovmsClient } from "@aws-sdk/client-lambda-microvms";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamoPlayerStore } from "@deadseed/players/dynamo";
import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from "aws-lambda";
import { handleRequest } from "../handleRequest.ts";
import { LobbyService } from "../LobbyService.ts";
import { DynamoLobbyStore } from "./DynamoLobbyStore.ts";
import { MicrovmMatchHost } from "./MicrovmMatchHost.ts";
import { readSettings } from "./settings.ts";

const settings = readSettings(process.env);

const database = DynamoDBDocumentClient.from(new DynamoDBClient(), {
  marshallOptions: { removeUndefinedValues: true },
});
const players = new DynamoPlayerStore({ client: database, table: settings.playersTable });
const lobby = new LobbyService({
  host: new MicrovmMatchHost({ client: new LambdaMicrovmsClient(), ...settings }),
  store: new DynamoLobbyStore({
    client: database,
    table: settings.lobbyTable,
    mostLobbies: settings.mostMatches,
    // A minute more than a match can last, so its place is never given away too early.
    lifeSeconds: (settings.mostMinutes + 1) * 60,
  }),
});

/** Answers the browser's requests. API Gateway has already turned away anyone not signed in. */
export async function handler(
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyStructuredResultV2> {
  const account = event.requestContext.authorizer?.jwt?.claims.sub;
  // Only possible if signing in has been switched off by mistake, so nobody is let in.
  if (typeof account !== "string" || !account) return { statusCode: 401 };

  const request = new Request(`https://lobby${event.rawPath}`, {
    method: event.requestContext.http.method,
    body: event.body ? Buffer.from(event.body, event.isBase64Encoded ? "base64" : "utf8") : null,
  });
  const response = await handleRequest(request, { lobby, players }, account);
  return {
    statusCode: response.status,
    headers: Object.fromEntries(response.headers),
    body: await response.text(),
  };
}
