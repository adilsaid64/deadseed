import { createServer, type Server } from "node:http";
import { handleRequest } from "../handleRequest.ts";
import type { LobbyService } from "../LobbyService.ts";

/** Lets an ordinary local web server answer with the same code a function will use on AWS. */
export function serve(lobby: LobbyService): Server {
  return createServer(async (incoming, outgoing) => {
    incoming.resume();
    const request = new Request(`http://localhost${incoming.url ?? "/"}`, {
      method: incoming.method ?? "GET",
    });
    const response = await handleRequest(request, lobby);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(await response.text());
  });
}
