import { WebSocketTransport } from "@colyseus/ws-transport";
import { limits } from "./limits.ts";

/** How browsers reach a match, and how it notices that one has gone quiet. */
export function newTransport(): WebSocketTransport {
  return new WebSocketTransport({
    pingInterval: limits.pingEverySeconds * 1000,
    pingMaxRetries: limits.mostPingsMissed,
  });
}
