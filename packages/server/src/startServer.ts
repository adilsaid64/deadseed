import { randomBytes } from "node:crypto";
import { createEndpoint, createRouter, matchMaker, Server } from "@colyseus/core";
import type { BiomeId } from "@deadseed/shared";
import { type MatchOptions, MatchRoom, openMatch } from "./connection/MatchRoom.ts";
import type { StatsSaver } from "./connection/Scorekeeper.ts";
import { TicketCheck } from "./connection/ticket.ts";
import { newTransport } from "./connection/transport.ts";
import { conquest, horde } from "./game/tuning.ts";
import { biomeOf } from "./game/world/biomes.ts";
import { createLifecycleServer } from "./hosting/lifecycle.ts";
import { readStartMessage } from "./hosting/startMessage.ts";
import { VACANCY_PATH } from "./hosting/vacancy.ts";

interface Settings {
  readonly gamePort: number;
  readonly lifecyclePort: number;
  /** Where to save what players do. Only called once a match starts. */
  readonly openPlayers: () => StatsSaver;
  /** Pretend network delay, for testing. */
  readonly addedDelayMs?: number;
  /** For testing how a match ends without waiting for it. */
  readonly secondsLong?: number;
  /** For looking at one kind of map. Without it, every match gets a random one. */
  readonly biome?: BiomeId;
  /** Shuts down wherever this is running. Without it, the program just ends. */
  readonly shutDownHost?: (matchId: string) => Promise<void>;
}

/** Waits to be told to run its one match, then ends along with it. */
export async function startServer(settings: Settings): Promise<void> {
  const { addedDelayMs = 0, gamePort, lifecyclePort, openPlayers, shutDownHost } = settings;
  const { biome, secondsLong = conquest.secondsLong } = settings;
  const game = new Server({ transport: newTransport(), greet: false });
  game.define("match", MatchRoom);
  if (addedDelayMs > 0) game.simulateLatency(addedDelayMs);

  // Joining an existing match is the only thing anyone can ask for, and it takes a ticket.
  matchMaker.controller.exposedMethods = ["join"];

  let match: MatchRoom | undefined;
  game.router = createRouter({
    vacancy: createEndpoint(VACANCY_PATH, { method: "GET" }, async () =>
      match ? Response.json(match.vacancy) : new Response(null, { status: 503 }),
    ),
  });

  // Also saves everyone's stats. Shutting down the host makes AWS ask for this too, and it only
  // works once.
  let closing: Promise<void> | undefined;
  const close = (): Promise<void> => {
    closing ??= game.gracefullyShutdown(false);
    return closing;
  };

  async function end(matchId: string): Promise<void> {
    try {
      await shutDownHost?.(matchId);
    } catch (error) {
      console.error("Couldn't shut down the host", error);
    }
    await close();
    process.exit();
  }

  const lifecycle = createLifecycleServer({
    // Everything secret or random is made here, not at startup. On AWS, every match starts from the
    // same saved copy of this program, so anything made earlier would be shared between matches.
    async onRun(matchId, startMessage) {
      MatchRoom.tickets = new TicketCheck(readStartMessage(startMessage).ticketSecret);
      const options: MatchOptions = {
        mapCode: newMapCode(biome),
        secretSeed: randomBytes(4).readUInt32LE(),
        mostZombies: horde.mostAlive,
        hasNests: true,
        hasWaves: true,
        secondsLong,
        players: openPlayers(),
        onOver: () => void end(matchId),
      };
      match = await openMatch(options);
      console.log(`Match started on port ${gamePort}`);
    },
    // AWS stops everything once this has been answered, so it has to finish first.
    onTerminate: close,
  });

  await game.listen(gamePort);
  lifecycle.listen(lifecyclePort);
}

/** Nobody can guess it, so nobody can work out a map before they have seen it. */
function newMapCode(biome?: BiomeId): string {
  for (;;) {
    const code = randomBytes(6).toString("base64url");
    if (!biome || biomeOf(code).id === biome) return code;
  }
}
