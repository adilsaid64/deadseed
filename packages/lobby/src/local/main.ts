import { FilePlayerStore } from "@deadseed/players/file";
import { LobbyService } from "../LobbyService.ts";
import { LocalMatchHost } from "./LocalMatchHost.ts";
import { MemoryLobbyStore } from "./MemoryLobbyStore.ts";
import { serve } from "./serve.ts";

const port = Number(process.env.LOBBY_PORT ?? 8081);
const host = new LocalMatchHost();
const MOST_MATCHES = 6;
const worlds = new Map<string, LobbyService>();

function lobbyIn(world: string): LobbyService {
  const lobby =
    worlds.get(world) ?? new LobbyService({ host, store: new MemoryLobbyStore(MOST_MATCHES) });
  worlds.set(world, lobby);
  return lobby;
}

serve({ lobbyIn, players: new FilePlayerStore() }).listen(port, () =>
  console.log(`Lobby ready on port ${port}`),
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    host.stopAll();
    process.exit();
  });
}
