import { FilePlayerStore } from "@deadseed/players/file";
import { ports } from "../hosting/ports.ts";
import { startServer } from "../startServer.ts";

await startServer({
  gamePort: Number(process.env.PORT ?? ports.game),
  lifecyclePort: Number(process.env.LIFECYCLE_PORT ?? ports.lifecycle),
  openPlayers: () => new FilePlayerStore(),
  addedDelayMs: Number(process.env.ADDED_DELAY_MS ?? 0),
  ...(process.env.MATCH_SECONDS && { secondsLong: Number(process.env.MATCH_SECONDS) }),
});
