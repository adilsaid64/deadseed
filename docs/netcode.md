# Netcode

The server runs the match at 30 updates a second and decides everything that matters. Browsers predict their own player's movement so it feels instant. Hidden positions are sent only while that player can see them. Bases, scores, the roster, and the clock are public.

## Two layers on the match

[`Match`](../packages/server/src/game/Match.ts) is the game. [`MatchRoom`](../packages/server/src/connection/MatchRoom.ts) is the Colyseus room. It checks tickets, holds seats, feeds inputs into the match, rewinds positions for shots, and rebuilds each client's view before every patch.

```mermaid
flowchart TB
  Input[Local input] --> Predict[takeTurn]
  Input --> Room[MatchRoom]
  Room --> Match[Match.step]
  Match --> State[Match state]
  State --> View[StateView per player]
  View --> Reconcile[Reconcile local player]
  Predict --> Draw[Draw]
  Reconcile --> Draw
```

The room uses a fixed timestep of 30 Hz, and patches at the same rate. [`TICKS_PER_SECOND`](../packages/shared/src/tuning.ts) is shared, so the browser's prediction steps at the same rate.

One process runs one match. The process owns the lifetime, including the wait for results and the shutdown of the host.

## What the browser predicts

Local movement uses the same step as the server: [`takeTurn`](../packages/shared/src/rules/turn.ts). [`prediction.ts`](../packages/client/src/match/prediction.ts) reads controls, sends one input per due tick, and runs that step on the local player.

Predicted fields are position, aim, heading, dash, shot cooldown, slot, holding, shot counts, ammo fired, and condition. The server alone changes health. Pickup, bag contents, zombies, loot, doors, bases, waves, and score stay on the server too.

Player coordinates are sent as float64 so prediction and reconciliation agree exactly. Zombies and ground items use float32. Nobody predicts them, and there are many more of them. See [`packages/shared/src/messages.ts`](../packages/shared/src/messages.ts).

Other players and zombies are drawn 100 ms in the past, so there is always a next place to move toward. A jump of more than 200 pixels is treated as a respawn and snapped.

Shots drawn in the browser are pictures. [`Fight`](../packages/client/src/match/Fight.ts) traces them against people currently in view. The server decides what was really hit.

## Fog of war is a protocol rule

Hidden players, zombies, and ground items are taken out of that client's [`StateView`](../packages/server/src/connection/MatchRoom.ts). The darkness overlay in the browser draws the same sight rules. Secrets stay off the wire because unseen entities are omitted from the view.

[`onBeforePatch`](../packages/server/src/connection/MatchRoom.ts) rebuilds each view immediately before send. Doing it earlier would let someone move out of sight in between.

- The local player is sent in full, including owner-only fields.
- Other players, zombies, and ground items are included while [`canSee`](../packages/shared/src/rules/vision.ts) says they are in view, with a small early-send margin.
- A squad is always told about the doors of bases it holds. Other doors are included only while they can be seen.
- A wave warning goes only to the squad whose base is the target.

Owner-only fields use `OWNER_ONLY` in the schema: health, bag, ammo, heading, cooldowns, and the connection id the browser uses to find itself. The roster is public, so nothing on it may hint at where someone is.

Door health is sent as a percentage. The real hit points stay in [`packages/server/src/game/tuning.ts`](../packages/server/src/game/tuning.ts). Shared tuning in [`packages/shared/src/tuning.ts`](../packages/shared/src/tuning.ts) holds the public play numbers both sides use to move, shoot, and see. Damage, zombie health, and door hit points stay on the server.

When a connection drops, hidden entities are stripped from the view. A reconnect then cannot leak where someone went while the player was away. Tests inspect the raw frames. See [`visibility.test.ts`](../packages/server/src/connection/visibility.test.ts).

## Sight

Walking sight is a torch cone. Swimming sight is a short circle. Anything close enough is noticed regardless of facing. Line of sight uses tile stepping, and a target counts as seen if the middle or either shoulder is visible. See [`vision.ts`](../packages/shared/src/rules/vision.ts).

The early-send margin is a little extra distance and angle, so entities do not pop in late. Every bit of that margin is something a modified client could see, so it is kept small. See `fairness.earlySend` in [`packages/server/src/game/tuning.ts`](../packages/server/src/game/tuning.ts).

The same `canSee` check is used for network culling, zombie spawn, loot refill, and pickup. The night overlay uses the same sight distance. See [The client](client.md).

## Fairness

Each player earns one simulation step per tick, and may save up a few to catch up after a hitch. Extra inputs cannot move anyone faster. See [`Match.#act`](../packages/server/src/game/Match.ts).

Inputs are sanitised: move amounts stay in range, aim stays within a half turn, and the bag slot stays inside the bag. Movement uses direction.

Shots are judged against where the shooter saw the target. The room keeps a short history of player and zombie positions, up to a few hundred milliseconds. See `allowRewindState` in [`MatchRoom`](../packages/server/src/connection/MatchRoom.ts) and [`shoot.ts`](../packages/server/src/game/shoot.ts).

Repair uses the same owed-tick budget, so a slow phone cannot spam repairs by sending more messages.

## Secrets that stay on the server

The map code and the secret seed are created when the match is told to run. Browsers receive the finished packed map and an `artSeed` for drawing. Loot and zombie spawn random numbers come from the secret seed. Entity ids use cryptographic random bytes, so a client cannot invert the generator. See [`startServer`](../packages/server/src/startServer.ts) and [`Horde`](../packages/server/src/game/zombies/Horde.ts). Why those secrets wait until `run` is in [Hosting](hosting.md).

## What everyone is told

Bases, scores, the roster, the clock, and capture progress are public. Positions, loot, zombies, foreign doors, and incoming waves are view-filtered. That split is in [`MatchState`](../packages/shared/src/messages.ts).
