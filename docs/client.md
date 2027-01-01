# The client

The browser game is a Phaser app in [`packages/client`](../packages/client). It shows the menu, joins a match through the lobby, draws the world, and predicts the local player. The server still decides the match. See [Netcode](netcode.md).

## Screens

[`main.ts`](../packages/client/src/main.ts) is the flow:

```mermaid
flowchart LR
  Menu --> Waiting[Waiting room]
  Menu --> Match[Match]
  Waiting --> Match
  Match --> Results
  Results --> Menu
  Match --> Menu
```

The menu handles sign-in, Play, join-by-code, name, and stats. After a successful join, the match code is written into the URL hash so a friend can use the same link. If the local player is already in the world, the match opens at once. Otherwise the waiting room stays up until they arrive.

When the phase becomes over, the HUD hides and the results screen shows. Leaving, or the match closing, returns to the menu.

Phaser's smooth step is turned off when a scene opens, so a slow machine does not turn the player slowly. See [`openScene`](../packages/client/src/scene/openScene.ts).

## Joining

[`subprotocols.ts`](../packages/client/src/online/subprotocols.ts) loads first. Browsers cannot set headers on a WebSocket, so on AWS the MicroVM access token travels as subprotocols. Colyseus has no hook for extra protocols, so this file patches `WebSocket` before Colyseus loads.

The rest of the join path is in [Matches](matches.md). On the client, [`play.ts`](../packages/client/src/online/play.ts) finds a match and [`connect.ts`](../packages/client/src/online/connect.ts) consumes the reserved seat. Locally, Vite proxies `/api` to the lobby. On AWS, `/api` is the same origin as the page.

Sign-in is skipped when the Cognito environment variables are missing. See [`signIn.ts`](../packages/client/src/online/signIn.ts). The lobby checks every request.

## In a match

[`MatchScene`](../packages/client/src/match/MatchScene.ts) unpacks the map, draws the world, and runs the frame loop. Each frame, prediction advances as many 30 Hz steps as are due. See [`prediction.ts`](../packages/client/src/match/prediction.ts).

Prediction and interpolation are in [Netcode](netcode.md). On this side, [`Crowd`](../packages/client/src/match/Crowd.ts) hides people the server sent a little early, using local [`canSee`](../packages/shared/src/rules/vision.ts), so the early-send margin does not flash someone into view.

Doors that open rewrite the local tile grid, so prediction and sight match the server. Unknown foreign doors are treated as shut unless they were last seen broken.

Shots, blood, and hit flashes are pictures. [`Fight`](../packages/client/src/match/Fight.ts) traces against people currently in view.

The HUD covers the minimap, capture bar, waypoints, door pictures, and repair or pickup prompts.

## Art drawn by code

The world is drawn by code. [`drawWorld`](../packages/client/src/scene/drawWorld.ts) builds the map in layers:

1. [`paintGround`](../packages/client/src/art/world/ground.ts) paints one canvas the size of the map: terrain, shores, roads, furniture, and walls.
2. Water glints move on top.
3. Trees are Phaser images, so they can stand in front of people.
4. In the city, neon is drawn above the night overlay.

Countryside shores and roads are ragged. City streets are straight. The biome look comes from [`scenery.ts`](../packages/client/src/art/world/scenery.ts) and [`palette.ts`](../packages/client/src/palette.ts). `artSeed` nudges colours so two maps of the same biome still differ. See [`colour.ts`](../packages/client/src/art/colour.ts).

Ground details must be walk-over and see-through. Anything that can hide a person is a tree tile. In the city, those tiles are drawn as street props: containers, vending machines, kiosks, and coolers.

People get a look from their id, coat, and `artSeed`. Coats are unique in a match and assigned by the server. Zombies share a small set of looks per kind, drawn at the size of their hit radius. Pictures are cached canvases. See [`Character`](../packages/client/src/art/characters/Character.ts) and [`look.ts`](../packages/client/src/art/people/look.ts).

## Night

[`Night`](../packages/client/src/art/Night.ts) covers the world in darkness and cuts out what the local player can see. It uses the same [`sightDistance`](../packages/shared/src/rules/vision.ts) as the rules, including the short circle while swimming. Light eases when entering or leaving water.

City neon shows in the dark and lights only itself. A glow on the ground would hint at people and doors the player cannot see. See [`Neon`](../packages/client/src/art/world/neon/Neon.ts).

The overlay draws sight. Hidden entities are kept off the wire by the match. See [Netcode](netcode.md).
