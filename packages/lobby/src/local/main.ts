import { LobbyService } from "../LobbyService.ts";
import { MemoryLobbyStore } from "../LobbyStore.ts";
import { LocalMatchHost } from "./LocalMatchHost.ts";
import { serve } from "./serve.ts";

const port = Number(process.env.LOBBY_PORT ?? 8081);
const host = new LocalMatchHost(Number(process.env.MOST_MATCHES ?? 6));
const lobby = new LobbyService({ host, store: new MemoryLobbyStore() });

serve(lobby).listen(port, () => console.log(`Lobby ready on port ${port}`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    host.stopAll();
    process.exit();
  });
}
