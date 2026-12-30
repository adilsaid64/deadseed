import type { PlayerStore } from "@deadseed/players";
import { type RenameReply, readName, UNNAMED } from "@deadseed/shared/lobby";
import type { LobbyService } from "./LobbyService.ts";

interface Services {
  readonly lobby: LobbyService;
  readonly players: PlayerStore;
}

/**
 * The lobby's web address. Uses standard requests and replies, so it runs both locally and as an AWS
 * function. Whoever calls this has already checked which account is asking.
 */
export async function handleRequest(
  request: Request,
  { lobby, players }: Services,
  account: string,
): Promise<Response> {
  const asked = `${request.method} ${new URL(request.url).pathname}`;
  try {
    if (asked === "GET /api/player") return reply(200, await players.find(account));
    if (asked === "PUT /api/player") return reply(200, await rename(request, players, account));
    if (asked === "POST /api/lobbies") return reply(200, await lobby.create(account));
    const join = /^POST \/api\/lobbies\/([A-Za-z0-9]{1,12})\/join$/.exec(asked);
    if (join?.[1]) {
      const { name = UNNAMED } = await players.find(account);
      return reply(200, await lobby.join(join[1], { account, name }));
    }
    return reply(404, { error: "Not found" });
  } catch (error) {
    console.error(error);
    return reply(500, { error: "Something went wrong" });
  }
}

async function rename(
  request: Request,
  players: PlayerStore,
  account: string,
): Promise<RenameReply> {
  const body = (await request.json().catch(() => undefined)) as { name?: unknown } | undefined;
  const name = readName(body?.name);
  if (!name) return { status: "not-allowed" };
  await players.setName(account, name);
  return { status: "saved", name };
}

function reply(status: number, body: object): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
