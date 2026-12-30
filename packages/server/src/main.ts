import { randomBytes } from "node:crypto";
import { matchMaker, Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { type MatchOptions, MatchRoom } from "./connection/MatchRoom.ts";
import { TicketCheck } from "./connection/ticket.ts";
import { horde } from "./game/tuning.ts";
import { createLifecycleServer } from "./hosting/lifecycle.ts";
import { readStartMessage } from "./hosting/startMessage.ts";

const gamePort = Number(process.env.PORT ?? 8080);
const lifecyclePort = Number(process.env.LIFECYCLE_PORT ?? 9000);
/** Pretend network delay, for testing. */
const addedDelayMs = Number(process.env.ADDED_DELAY_MS ?? 0);

const game = new Server({ transport: new WebSocketTransport(), greet: false });
game.define("match", MatchRoom);
if (addedDelayMs > 0) game.simulateLatency(addedDelayMs);

// Joining an existing match is the only thing anyone can ask for, and it takes a ticket.
matchMaker.controller.exposedMethods = ["join"];

const lifecycle = createLifecycleServer({
  // Everything secret or random is made here, not at startup. On AWS, every match starts from the
  // same saved copy of this program, so anything made earlier would be shared between matches.
  async onRun(startMessage) {
    MatchRoom.tickets = new TicketCheck(readStartMessage(startMessage).ticketSecret);
    const options: MatchOptions = {
      mapCode: randomBytes(6).toString("base64url"),
      secretSeed: randomBytes(4).readUInt32LE(),
      mostZombies: horde.mostAlive,
      onOver: () => void game.gracefullyShutdown(),
    };
    await matchMaker.createRoom("match", options);
    console.log(`Match started on port ${gamePort}`);
  },
  async onTerminate() {
    setImmediate(() => void game.gracefullyShutdown());
  },
});

await game.listen(gamePort);
lifecycle.listen(lifecyclePort);
