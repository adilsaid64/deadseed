import { createServer, type IncomingMessage, type Server } from "node:http";
import { LOCAL_PLAYER_HEADER } from "@deadseed/shared/lobby";
import { handleRequest } from "../handleRequest.ts";

/** Lets an ordinary local web server answer with the same code the function on AWS uses. */
export function serve(services: Parameters<typeof handleRequest>[1]): Server {
  return createServer(async (incoming, outgoing) => {
    const account = incoming.headers[LOCAL_PLAYER_HEADER];
    if (typeof account !== "string" || !account) {
      incoming.resume();
      outgoing.writeHead(401).end();
      return;
    }
    const request = new Request(`http://localhost${incoming.url ?? "/"}`, {
      method: incoming.method ?? "GET",
      body: await readBody(incoming),
    });
    const response = await handleRequest(request, services, account);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(await response.text());
  });
}

/** Requests that only ask for something may not have a body at all, not even an empty one. */
async function readBody(incoming: IncomingMessage): Promise<string | null> {
  let body = "";
  for await (const chunk of incoming) body += chunk;
  return body || null;
}
