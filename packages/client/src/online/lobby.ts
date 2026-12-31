import type { CreateReply, JoinReply, PlayerProfile, RenameReply } from "@deadseed/shared/lobby";
import { NAME_LENGTH } from "@deadseed/shared/lobby";
import { signIn } from "./signIn.ts";

type ReadyReply = Extract<JoinReply, { status: "ready" }>;

/** A problem to show the player, in words they can act on. */
export class LobbyProblem extends Error {}

const POLL_MS = 400;
const LONGEST_WAIT_MS = 60_000;

export async function createLobby(): Promise<string> {
  const reply = await ask<CreateReply>("POST", "/api/lobbies");
  switch (reply.status) {
    case "created":
      return reply.code;
    case "busy":
      throw new LobbyProblem("Every match is taken. Try again soon.");
    case "has-one":
      throw new LobbyProblem(`You already have a match running. Its code is ${reply.code}.`);
  }
}

/** Waits for the match to start if it has to. */
export async function joinLobby(code: string): Promise<ReadyReply> {
  const giveUpAt = Date.now() + LONGEST_WAIT_MS;
  while (Date.now() < giveUpAt) {
    const reply = await ask<JoinReply>("POST", `/api/lobbies/${encodeURIComponent(code)}/join`);
    switch (reply.status) {
      case "ready":
        return reply;
      case "not-found":
        throw new LobbyProblem("No match has that code. Check it, or create a new one.");
      case "starting":
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }
  throw new LobbyProblem("The match took too long to start. Try creating a new one.");
}

/** Who the player is, and what they have done in every match so far. */
export function readProfile(): Promise<PlayerProfile> {
  return ask<PlayerProfile>("GET", "/api/player");
}

/** Returns the name as it was saved. */
export async function saveName(typed: string): Promise<string> {
  const reply = await ask<RenameReply>("PUT", "/api/player", { name: typed });
  if (reply.status === "saved") return reply.name;
  const { least, most } = NAME_LENGTH;
  throw new LobbyProblem(`Use ${least} to ${most} letters, numbers or spaces.`);
}

async function ask<Reply>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object,
): Promise<Reply> {
  const response = await send(method, path, body).catch(() => undefined);
  if (response?.status === 401) {
    signIn.forget();
    throw new LobbyProblem("Sign in again to keep playing.");
  }
  if (!response?.ok) throw new LobbyProblem("Can't reach the game right now. Try again.");
  return (await response.json()) as Reply;
}

/** Fails without a connection, which can already be needed to renew their sign-in. */
async function send(method: string, path: string, body?: object): Promise<Response> {
  const headers = await signIn.headers();
  return fetch(path, { method, headers, ...(body && { body: JSON.stringify(body) }) });
}
