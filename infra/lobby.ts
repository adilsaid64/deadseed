import { functionDefaults, logging } from "./functionDefaults";
import type { Limits } from "./limits";
import type { MatchServer } from "./matchServer";
import type { PlayersTable } from "./players";
import type { SignIn } from "./signIn";

interface Settings {
  readonly router: sst.aws.Router;
  readonly signIn: SignIn;
  readonly matchServer: MatchServer;
  readonly players: PlayersTable;
  readonly limits: Limits;
}

/** Creates matches and lets signed-in players into them. */
export function createLobby({ router, signIn, matchServer, players, limits }: Settings): void {
  const { connectors, executionRole, image, logs } = matchServer;

  const table = new sst.aws.Dynamo("Lobbies", {
    fields: { id: "string" },
    primaryIndex: { hashKey: "id" },
    ttl: "expiresAt",
  });

  // Its settings are read by packages/lobby/src/aws/settings.ts.
  const lobby = new sst.aws.Function("Lobby", {
    ...functionDefaults,
    handler: "packages/lobby/src/aws/function.handler",
    timeout: "29 seconds",
    memory: "512 MB",
    environment: {
      LOBBY_TABLE: table.name,
      PLAYERS_TABLE: players.name,
      MATCH_IMAGE: image.imageArn,
      MATCH_ROLE: executionRole.arn,
      MATCH_LOG_GROUP: logs.name,
      MATCH_INGRESS: connectors.ingress,
      MATCH_EGRESS: connectors.egress,
      MOST_MATCHES: String(limits.mostMatches),
      MOST_MINUTES: String(limits.mostMinutes),
    },
    permissions: [
      {
        actions: [
          "dynamodb:GetItem",
          "dynamodb:BatchGetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
        ],
        resources: [table.arn],
      },
      { actions: ["dynamodb:GetItem", "dynamodb:UpdateItem"], resources: [players.arn] },
      {
        actions: [
          "lambda:RunMicrovm",
          "lambda:GetMicrovm",
          "lambda:CreateMicrovmAuthToken",
          "lambda:TerminateMicrovm",
        ],
        resources: [image.imageArn],
      },
      { actions: ["lambda:PassNetworkConnector"], resources: ["*"] },
      { actions: ["iam:PassRole"], resources: [executionRole.arn] },
    ],
  });

  const api = new sst.aws.ApiGatewayV2("LobbyApi", {
    // The game shares its address, so no other site has any reason to call it.
    cors: false,
    accessLog: logging,
    transform: {
      stage: {
        // Plenty for this many players, and a flood gets turned away before it costs anything.
        defaultRouteSettings: { throttlingRateLimit: 20, throttlingBurstLimit: 40 },
      },
    },
  });
  const signedIn = api.addAuthorizer({
    name: "signedIn",
    jwt: { issuer: signIn.issuer, audiences: [signIn.clientId] },
  });
  const onlySignedIn = { auth: { jwt: { authorizer: signedIn.id } } };
  api.route("POST /api/lobbies", lobby.arn, onlySignedIn);
  api.route("POST /api/lobbies/{code}/join", lobby.arn, onlySignedIn);
  api.route("GET /api/player", lobby.arn, onlySignedIn);
  api.route("PUT /api/player", lobby.arn, onlySignedIn);
  router.route("/api", api.url);
}
