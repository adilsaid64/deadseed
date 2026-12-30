import { ports } from "../hosting/ports.ts";
import { startServer } from "../startServer.ts";

await startServer({
  gamePort: Number(process.env.PORT ?? ports.game),
  lifecyclePort: Number(process.env.LIFECYCLE_PORT ?? ports.lifecycle),
  addedDelayMs: Number(process.env.ADDED_DELAY_MS ?? 0),
});
