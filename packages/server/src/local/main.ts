import { FilePlayerStore } from "@deadseed/players/file";
import { BIOME_IDS } from "@deadseed/shared";
import { ports } from "../hosting/ports.ts";
import { startServer } from "../startServer.ts";

const { MAP } = process.env;
const biome = BIOME_IDS.find((id) => id === MAP);
if (MAP && !biome) throw new Error(`MAP can be ${BIOME_IDS.join(", ")}`);

await startServer({
  gamePort: Number(process.env.PORT ?? ports.game),
  lifecyclePort: Number(process.env.LIFECYCLE_PORT ?? ports.lifecycle),
  openPlayers: () => new FilePlayerStore(),
  addedDelayMs: Number(process.env.ADDED_DELAY_MS ?? 0),
  ...(biome && { biome }),
  ...(process.env.MATCH_SECONDS && { secondsLong: Number(process.env.MATCH_SECONDS) }),
});
