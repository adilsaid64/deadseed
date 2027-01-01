# Architecture

Deadseed is a top-down online zombie survival game that runs in the browser, for up to 12 players. Four squads of up to three capture bases on a new random map every match. The server runs the game. Browsers draw it and predict their own player's movement. Hidden positions stay off the wire. Bases, scores, and the roster are public.

This page is the map of the system. The pages linked at the end go into each part.

## The live system

On AWS, one CloudFront address serves the game and the lobby. After a player joins a match, the browser talks to that match directly.

```mermaid
flowchart LR
  Browser --> CloudFront
  Browser --> Cognito
  CloudFront --> Client[Static client]
  CloudFront --> LobbyAPI["/api lobby"]
  LobbyAPI --> Dynamo[DynamoDB]
  LobbyAPI --> MicroVM[Match MicroVM]
  Browser --> MicroVM
```

Cognito holds accounts. The lobby finds or starts matches and issues join tickets. Each match is one Lambda MicroVM, started on demand and shut down when the match is over. DynamoDB keeps lobby records and player names and stats.

Locally, `pnpm dev` starts the same pieces without AWS. The Vite client talks to a Node lobby. The lobby starts each match as a child process. Each browser tab is a different player, so you can try a match on one machine.

## Packages

| Folder | Role |
| --- | --- |
| [`packages/client`](../packages/client) | The browser game: menu, waiting room, match, and all the art |
| [`packages/server`](../packages/server) | Runs one match |
| [`packages/lobby`](../packages/lobby) | Finds and starts matches, and lets players in |
| [`packages/players`](../packages/players) | Names and stats |
| [`packages/shared`](../packages/shared) | Rules, map types, and messages that the browser and server both use |
| [`infra`](../infra) | Everything on AWS |

```mermaid
flowchart TB
  client --> shared
  server --> shared
  server --> players
  lobby --> shared
  lobby --> players
  lobby --> server
  players --> shared
```

These arrows are TypeScript package dependencies. [`infra`](../infra) is separate: it deploys the client, the lobby, the match server, the players table, Cognito, and CloudFront. See [Hosting](hosting.md).

The lobby depends on the server for tickets, ports, and the start message. The client build fails if server, lobby, or player-store code leaks into the browser bundle. See [`packages/client/vite.config.ts`](../packages/client/vite.config.ts).

## Three jobs

**The lobby finds a match.** [`LobbyService`](../packages/lobby/src/LobbyService.ts) sends a player to the fullest match with room, or starts a new one. The same request handler runs locally and as an AWS function. See [`packages/lobby/src/handleRequest.ts`](../packages/lobby/src/handleRequest.ts).

**Each match is one process.** [`startServer`](../packages/server/src/startServer.ts) waits to be told to run, opens one Colyseus room, and shuts the host down when the match is over. On AWS that host is a MicroVM. Locally it is a child process that speaks the same lifecycle protocol.

**The server is the authority.** [`Match`](../packages/server/src/game/Match.ts) steps the world 30 times a second. [`MatchRoom`](../packages/server/src/connection/MatchRoom.ts) feeds it inputs and decides what each player may be sent. Shared rules in [`packages/shared/src/rules`](../packages/shared/src/rules) let the browser predict its own player with the same step the server uses.

## Local and AWS

| | `pnpm dev` | AWS |
| --- | --- | --- |
| Game address | `http://localhost:5173` | CloudFront |
| Sign-in | None. Each tab is a player | Cognito |
| Lobby | Long-lived Node process | Lambda behind `/api` |
| Matches | Child processes | One MicroVM per match |
| Names and stats | JSON files in a temp folder | DynamoDB |

The play path is the same in both places: find a match, wait until it is ready, join with a ticket, then connect over WebSocket. [Matches](matches.md) follows that path. [Hosting](hosting.md) covers the deploy differences.

## Read next

- [Matches](matches.md): from Play to a running match, and how it ends
- [Netcode](netcode.md): authority, prediction, fog of war, and fairness
- [The game](game.md): rules, world generation, zombies, and combat
- [The client](client.md): Phaser, prediction, and art drawn by code
- [Hosting](hosting.md): local vs AWS, MicroVMs, identity, and cost limits
