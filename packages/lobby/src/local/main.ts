import { FilePlayerStore } from "@deadseed/players/file";
import { LobbyService } from "../LobbyService.ts";
import { LocalMatchHost } from "./LocalMatchHost.ts";
import { MemoryLobbyStore } from "./MemoryLobbyStore.ts";
import { serve } from "./serve.ts";

const port = Number(process.env.LOBBY_PORT ?? 8081);
const host = new LocalMatchHost();
const store = new MemoryLobbyStore(Number(process.env.MOST_MATCHES ?? 6));
const lobby = new LobbyService({ host, store });

serve({ lobby, players: new FilePlayerStore() }).listen(port, () =>
  console.log(`Lobby ready on port ${port}`),
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    host.stopAll();
    process.exit();
  });
}
