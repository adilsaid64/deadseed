import type { LobbyService } from "./LobbyService.ts";

/**
 * The lobby's web address. Uses standard requests and replies, so it runs both locally and as an AWS
 * function. Whoever calls this has already checked who the player is, if there is signing in.
 */
export async function handleRequest(
  request: Request,
  lobby: LobbyService,
  player?: string,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method !== "POST") return reply(404, { error: "Not found" });
  try {
    if (pathname === "/api/lobbies") return reply(200, await lobby.create(player));
    const join = /^\/api\/lobbies\/([A-Za-z0-9]{1,12})\/join$/.exec(pathname);
    if (join?.[1]) return reply(200, await lobby.join(join[1]));
    return reply(404, { error: "Not found" });
  } catch (error) {
    console.error(error);
    return reply(500, { error: "Something went wrong" });
  }
}

function reply(status: number, body: object): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
