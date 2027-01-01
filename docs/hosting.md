# Hosting

Deadseed runs the same lobby and match code in two places. Locally, matches are child processes on your machine. On AWS, each match is a Lambda MicroVM. The short comparison is in [Architecture](architecture.md). This page is the deploy detail.

## Local and AWS

| | `pnpm dev` | AWS |
| --- | --- | --- |
| What starts | Vite client and lobby | `pnpm sst deploy` |
| Game address | `http://localhost:5173` | CloudFront |
| `/api` | Vite proxy to the lobby | Same CloudFront host |
| Sign-in | None. Each tab is a player | Cognito |
| Lobby | Long-lived Node HTTP | Lambda behind API Gateway |
| Lobby store | Memory | DynamoDB, with TTL |
| Players | JSON files in a temp folder | DynamoDB |
| Matches | Child Node processes | One MicroVM per match |
| Match to browser | WebSocket on localhost | MicroVM HTTPS, token in subprotocols |
| Stats writes | File store | DynamoDB `UpdateItem` |
| Match shutdown | Process exit | Match calls `TerminateMicrovm` |

`pnpm dev` starts the Vite client and the lobby. Browser tests use that local lobby and real match processes. A second Vite origin with a fake Cognito covers the AWS-shaped sign-in. See [`playwright.config.ts`](../playwright.config.ts).

## One lobby, two hosts

[`handleRequest`](../packages/lobby/src/handleRequest.ts) is a Fetch handler. Whoever calls it has already decided which account is asking. Locally, [`serve.ts`](../packages/lobby/src/local/serve.ts) requires `x-local-player`. On AWS, API Gateway checks the Cognito JWT, and [`function.ts`](../packages/lobby/src/aws/function.ts) reads the subject. A missing subject is refused.

[`LobbyService`](../packages/lobby/src/LobbyService.ts) talks to two interfaces:

- [`LobbyStore`](../packages/lobby/src/LobbyStore.ts): memory locally, DynamoDB on AWS
- [`MatchHost`](../packages/lobby/src/MatchHost.ts): child processes locally, MicroVMs on AWS

[`LocalMatchHost`](../packages/lobby/src/local/LocalMatchHost.ts) starts [`packages/server/src/local/main.ts`](../packages/server/src/local/main.ts) and speaks the same lifecycle HTTP that AWS uses: wait until ready, then `run` with the start message. The client still sends the MicroVM protocol names locally, so the join path is the one AWS uses.

## AWS topology

```mermaid
flowchart TB
  Browser --> Cognito
  Browser --> Router[CloudFront router]
  Router --> Site[Static client]
  Router --> API["/api"]
  API --> Gateway[API Gateway JWT]
  Gateway --> Lobby[Lobby Lambda]
  Lobby --> Lobbies[(Lobbies)]
  Lobby --> Players[(Players)]
  Lobby --> MicroVM[Match MicroVM]
  Browser --> MicroVM
  MicroVM --> Players
```

[`sst.config.ts`](../sst.config.ts) wires the stack in `eu-west-2`. Production keeps player data. Other stages can be torn down.

The router serves the built client and `/api` from one address, so the browser uses relative `/api` and CORS stays off. See [`infra/site.ts`](../infra/site.ts) and [`infra/lobby.ts`](../infra/lobby.ts).

After join, the browser connects to the MicroVM endpoint. The lobby asks AWS for a token that opens the game port. The lifecycle port can start and stop the match. See [`ports.ts`](../packages/server/src/hosting/ports.ts) and [`MicrovmMatchHost`](../packages/lobby/src/aws/MicrovmMatchHost.ts).

## Starting a match on AWS

[`infra/matchCode.ts`](../infra/matchCode.ts) builds the server, zips the bundle, and uploads it under a content hash, so the image rebuilds when the bundle changes. [`infra/matchServer.ts`](../infra/matchServer.ts) defines the MicroVM image, the match role, and a daily cleanup of old image versions.

[`startServer`](../packages/server/src/startServer.ts) listens on the game port and the lifecycle port. It waits for `run`. Only then does it create the ticket checker, the map code, and the secret seed. Every match is a copy of the same saved image, so anything random made at startup would be shared.

The match shuts itself down when it is over or abandoned. Idle MicroVMs are also capped, and AWS stops a match after the hard time limit in [`infra/limits.ts`](../infra/limits.ts).

## Identity and least privilege

Cognito holds email accounts. The browser talks to Cognito directly. Passwords stay between the browser and Cognito. See [`infra/signIn.ts`](../infra/signIn.ts) and [`Cognito.ts`](../packages/client/src/online/Cognito.ts).

The match role may write logs, add to player stats, and terminate its own MicroVM. Stats updates cover the stats attributes and return no item data. Names stay on the lobby. See [`infra/matchServer.ts`](../infra/matchServer.ts).

On DynamoDB, stats use `ADD` so concurrent matches do not lose counts. Best score is a conditional update. See [`DynamoPlayerStore`](../packages/players/src/DynamoPlayerStore.ts).

Lobby places are Dynamo items. Claiming a place and writing the lobby is a transaction. Reads treat an item as gone once its expiry time has passed, because Dynamo TTL can lag. See [`DynamoLobbyStore`](../packages/lobby/src/aws/DynamoLobbyStore.ts).

Missing AWS environment variables fail at Lambda startup. The lobby fails closed.

## Cost limits

[`infra/limits.ts`](../infra/limits.ts) keeps the bill small:

- A handful of matches may run at once.
- AWS shuts a match down after a hard time limit.
- A monthly budget alert emails as spending approaches the cap. Spending continues until you act on the alert.

The deploy asks for `AlertEmail` as an SST secret. Logs are kept for a day. The lobby API is throttled. See [`infra/budget.ts`](../infra/budget.ts) and [`infra/lobby.ts`](../infra/lobby.ts).

To invite someone to a deployed stage, `pnpm invite someone@example.com` creates a Cognito user. See [`scripts/invitePlayer.ts`](../scripts/invitePlayer.ts).

## Deploy

The README has the commands. After `pnpm sst deploy --stage dev`, SST prints the game address. `pnpm sst remove --stage dev` deletes that stage. Production is protected and retains player data.
