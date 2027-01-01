# The game

A match is a server-side simulation. [`Match`](../packages/server/src/game/Match.ts) owns the map, the squads, the bases, the horde, and the clock. Networking sits outside it. See [Netcode](netcode.md).

## Squads, bases, and winning

There are four squads of up to three, one for each landmark base: Hospital, Armoury, Garage, and Radio Tower. See [`packages/shared/src/tuning.ts`](../packages/shared/src/tuning.ts) and [`LANDMARKS`](../packages/shared/src/kinds.ts).

A match has three phases: waiting, playing, and over. After the start, capture is occupancy. One side must be alone in the base, with no defenders and no zombies inside. Progress drains if the takers leave. Everyone is told who holds each base and how far a capture has got. See [`Bases`](../packages/server/src/game/Bases.ts) and [`BaseState`](../packages/shared/src/messages.ts).

Points come from holding extra bases, from enemy kills, and from keeping a base through a wave. The first base earns nothing per second, so sitting at home is a weak plan. Friendly fire still hurts. Only enemy kills score. Rank is points, then bases. See [`Contest`](../packages/server/src/game/Contest.ts) and [`ranking.ts`](../packages/shared/src/rules/ranking.ts).

A squad that holds every base wins at once, once the match has had rival squads. A squad with nobody to beat plays on for score, even with every base. Otherwise the match lasts ten minutes.

The dead wait, then come back in a held base with no enemies inside. If no such base is free for long enough, they come back at the edge of the map. Death drops loot, keeping the starting pistol. If a squad empties, it abandons its bases.

## One tick

While the match is waiting, [`Match.step`](../packages/server/src/game/Match.ts) counts down the auto-start. Once it is playing, a tick moves the world forward in this order:

1. Each survivor acts from queued input, including repair.
2. Doors open and close.
3. Waves, then the horde, then loot refill.
4. The dead respawn.
5. Bases capture.
6. The clock and the win check.

```mermaid
flowchart TB
  Act[Survivors act] --> Doors[Doors]
  Doors --> Waves[Waves]
  Waves --> Horde[Horde]
  Horde --> Loot[Loot]
  Loot --> Respawn[Respawn]
  Respawn --> Bases[Capture]
  Bases --> Contest[Clock and winner]
```

## World generation

Maps are generated only on the server. Browsers receive the finished tiles, buildings, doors, furniture, biome, and `artSeed`. The map code stays on the server, and it is random, so nobody can grow the map before they have seen it. See [`generateMap`](../packages/server/src/game/world/generateMap.ts) and [`startServer`](../packages/server/src/startServer.ts).

The same code always grows the same map. The biome is one of town, frozen, dust, marsh, or city. Town, frozen, dust, and marsh share the countryside layout, with different water and wood. The city has its own street grid. See [`biomes.ts`](../packages/server/src/game/world/biomes.ts).

```mermaid
flowchart LR
  Code[Map code] --> Biome[Biome]
  Code --> Layout[64 by 64 tiles]
  Layout --> Buildings[Walls, rooms, doors]
  Buildings --> Furniture[Furniture]
  Furniture --> Check{Connected and furnished?}
  Check -->|retry| Layout
  Check -->|done| Map[Finished map]
```

Generation retries until most walkable tiles can be reached from the centre, there is enough open ground, and every landmark has the furniture it needs. After the last try, the map is accepted as it is.

Countryside maps use noise for lakes and woods, put one landmark in each quarter, and join places with roads. Roads over water become bridges. City maps have a canal, a ring road, avenues, and packed lots.

Buildings are constructed from plans: walls, rooms, doorways, then furniture. Landmark bases have lockable doors. Ordinary buildings have open doorways. Furniture placement is rejected if it would cut the floor in two, and nothing sits in a doorway.

`artSeed` is hashed from the map code. The client uses it for colours and other drawing details, so two maps of the same biome still look different.

## Doors

Only bases have lockable doors. Opening or breaking a door rewrites the tile grid: a closed door is a door tile, and an open or broken door is floor. That is the only map mutation. Movement, sight, and shooting all read the same grid. See [`Doors`](../packages/server/src/game/Doors.ts) and [`setDoor`](../packages/shared/src/rules/doors.ts).

Doors open for the squad that holds the base, or for anyone if nobody holds it. They stay open briefly, and they wait while a body is in the doorway. Repair is one door at a time, at a fixed rate. Broken doors stay open until the base is clear of attack, then return damaged. Changing holder replaces the doors at full health.

The browser copies door open and shut into its local tiles so prediction and sight stay consistent. A squad always knows its own doors. Other doors are known only while the ground beside them can be seen, because a closed door blocks sight of itself.

## Zombies

[`Horde`](../packages/server/src/game/zombies/Horde.ts) owns every zombie. There are walkers, runners, and brutes. Combat numbers live in server tuning. Browsers know hit radii so they can draw and trace shots.

The horde shares one chase map, rebuilt every few ticks from living player positions. A zombie chases the nearest living person, charges when the way is straight, and otherwise follows that field. Doors count as passable on the chase map, because zombies can break them. See [`ChaseMap`](../packages/server/src/game/zombies/ChaseMap.ts).

Ambient zombies arrive out of sight, away from bases, up to a cap that grows with the number of players. See [`Arrivals`](../packages/server/src/game/zombies/Arrivals.ts).

Unheld bases hold sleeping nests. Entering the building, or shooting one sleeper, wakes the nest. Taking a base clears that nest and grows the remaining nests. See [`Nest`](../packages/server/src/game/zombies/Nest.ts).

Waves attack a leading squad that still holds a base. The holding squad is warned first. Wave size grows with the wave count, extra bases, and extra people. Raiders path toward the target base unless a person is close enough to distract them. If the holder still has the base when the raid is dead, the squad scores for beating the wave. See [`Waves`](../packages/server/src/game/zombies/Waves.ts) and [`Raid`](../packages/server/src/game/zombies/Raid.ts).

Zombie and loot ids use cryptographic random bytes. The secret seed decides hidden behaviour. A client that sees one spawn still cannot predict the next.

## Combat, items, and sight

[`takeTurn`](../packages/shared/src/rules/turn.ts) is one player tick: condition, stance, turn rate, move or dash, then trigger. Walking and swimming change speed, dash, item use, and sight. Deep water is the inside of a 2 by 2 water block. One-tile streams stay walkable. See [`stance.ts`](../packages/shared/src/rules/stance.ts) and [`movement.ts`](../packages/shared/src/rules/movement.ts).

Guns are hitscan. Pellets spread evenly. Shots stop on tiles that block sight. The pistol needs no ammo. Other guns spend pouch ammo. Ammo gained and ammo fired are separate counters, so prediction writes only the fired counts. See [`shooting.ts`](../packages/shared/src/rules/shooting.ts) and [`ammo.ts`](../packages/shared/src/rules/ammo.ts).

The bag has a few slots. Ammo lives in a pouch. Pickup takes the nearest item in reach that the player can see. Ammo is collected by walking over it. A medkit heals over a short time, and interruption resets it.

Sight is shared by the server, the network filter, and the night overlay. The rules themselves are in [`vision.ts`](../packages/shared/src/rules/vision.ts). See [Netcode](netcode.md) and [The client](client.md).
