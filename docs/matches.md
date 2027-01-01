# Matches

A player signs in, asks the lobby for a place, and joins one match process. The lobby finds the match. The match checks a ticket. The browser talks to Cognito. The lobby API checks the access token.

## From Play to a seat

```mermaid
sequenceDiagram
  participant Browser
  participant Lobby
  participant Match
  Browser->>Lobby: POST /api/play
  alt no open match
    Lobby->>Match: start host with ticket secret
  end
  Browser->>Lobby: POST /api/lobbies/code/join
  Lobby->>Match: reserve a seat with a ticket
  Lobby-->>Browser: address, protocols, seat
  Browser->>Match: Colyseus join
  Note over Browser,Match: waiting room, then play
```

This is the Play path. The join form starts at the lobby join step.

1. Play asks [`joinAnyMatch`](../packages/client/src/online/play.ts) for a place. A friend's code in the URL hash, or in the join box, is tried first. If that match is closed, Play falls back to matchmaking. Submitting the join form goes straight to the typed code. See [`Menu`](../packages/client/src/menu/Menu.ts).
2. [`POST /api/play`](../packages/lobby/src/handleRequest.ts) asks [`LobbyService.findMatch`](../packages/lobby/src/LobbyService.ts) for the fullest open match. If none has room, it claims the lowest free numbered place and starts a match there. If every place is taken, the reply is `busy`.
3. Starting a match creates a lobby record with a `ticketSecret`, then asks the match host to start. Joining a match that is already running skips this step. Locally that host is a child process. On AWS it is a Lambda MicroVM. The secret travels only in the start message.
4. The browser polls [`POST /api/lobbies/:code/join`](../packages/lobby/src/LobbyService.ts) until the match is ready. The lobby signs a one-use ticket and reserves a Colyseus seat.
5. [`connectToMatch`](../packages/client/src/online/connect.ts) opens the WebSocket, consumes that seat, and waits until the local player has arrived in the room state.

A match that is still starting looks open, with nobody in it, for up to a minute. Players who press Play at the same moment share that match. After that, a lobby with no ready match is dropped.

## Who the player is

On AWS, the browser talks to Cognito itself. Passwords stay between the browser and Cognito. Lobby calls send the access token. API Gateway checks it. The lobby function uses the Cognito subject as the account. See [`packages/client/src/online/signIn.ts`](../packages/client/src/online/signIn.ts) and [`packages/lobby/src/aws/function.ts`](../packages/lobby/src/aws/function.ts).

Locally there is no sign-in. Each tab makes up an id, keeps it in `sessionStorage`, and sends it as `x-local-player`. Refreshing a tab keeps the same player. A new tab is a new player.

Names and stats live in [`packages/players`](../packages/players). The lobby reads a profile and sets a name. A match adds stats. Until someone picks a name, other players see `Survivor`.

## Tickets

[`signTicket`](../packages/server/src/connection/ticket.ts) makes an HMAC ticket that names the account, the display name, a unique id, and an expiry 30 seconds ahead. [`TicketCheck`](../packages/server/src/connection/ticket.ts) on the match accepts each ticket once.

Players reach a match through the lobby, and joining takes a ticket. Colyseus is only allowed to `join`. See [`startServer`](../packages/server/src/startServer.ts).

Join retries mint a new ticket each time, because a used ticket is spent. The lobby retries when a match that has just started refuses a seat.

Inside the match, player ids are random. The Cognito account stays on the seat. A second connection for the same account takes over the first, which is closed with `PlayingElsewhere`. A dropped connection keeps the seat for a minute, so a refresh can rejoin. See [`Seats`](../packages/server/src/connection/Seats.ts) and [`MatchRoom`](../packages/server/src/connection/MatchRoom.ts).

## Waiting, then playing

Everyone who joins before the start is in the roster. Nobody is out in the world yet. Players can change squad. Only the host can send `Start`. If nobody starts, the match begins by itself after a minute, so one idle player cannot hold everyone else. See [`Match`](../packages/server/src/game/Match.ts).

The first player is the host. If the host drops, the role passes to the longest-present connected player.

Late joiners go straight in while enough of the match remains. A match that is full, over, or nearly over reports that it is closed, and the lobby looks elsewhere.

The browser shows [`WaitingRoom`](../packages/client/src/menu/WaitingRoom.ts) until the local player is in the world, then opens [`MatchScene`](../packages/client/src/match/MatchScene.ts). See [`packages/client/src/main.ts`](../packages/client/src/main.ts).

## How a match ends

Win conditions live in [`Contest`](../packages/server/src/game/Contest.ts). See [The game](game.md).

When the match is over, simulation stops and the state is frozen for the results screen. New players are refused. People already in the match can still reconnect.

The room then waits so everyone can see who won. It also closes if nobody ever joined, or if every seat has been empty for a short while. Those waits live in [`packages/server/src/connection/limits.ts`](../packages/server/src/connection/limits.ts).

Stats are saved when a player drops, leaves, or the room is disposed. Closing waits for those writes. Then [`startServer`](../packages/server/src/startServer.ts) shuts the host down. On AWS the match terminates its own MicroVM, because AWS bills until that happens. See [`packages/server/src/aws/main.ts`](../packages/server/src/aws/main.ts).

## Finding room

The lobby asks each running match `GET /vacancy`. A match is open if it has a free seat, is still worth joining, and is not closing. See [`vacancy`](../packages/server/src/hosting/vacancy.ts).

Places are a small set of numbered slots, which is how the concurrent match cap is enforced. Claiming a place and writing the lobby record is atomic. If saving the match id fails after a host has started, the lobby stops that host before freeing the place, so an untracked match cannot keep running.

Lobby codes are five characters from an alphabet with no `0`, `O`, `1`, `I`, or `L`. See [`newLobby`](../packages/lobby/src/newLobby.ts).
