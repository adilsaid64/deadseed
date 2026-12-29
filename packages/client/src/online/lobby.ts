import type { CreateReply, JoinReply } from "@deadseed/shared/lobby";

type ReadyReply = Extract<JoinReply, { status: "ready" }>;

/** A problem to show the player, in words they can act on. */
export class LobbyProblem extends Error {}

const POLL_MS = 400;
const LONGEST_WAIT_MS = 60_000;

export async function createLobby(): Promise<string> {
  const reply = await ask<CreateReply>("/api/lobbies");
  if (reply.status === "busy") throw new LobbyProblem("Every match is taken. Try again soon.");
  return reply.code;
}

/** Waits for the match to start if it has to. */
export async function joinLobby(code: string): Promise<ReadyReply> {
  const giveUpAt = Date.now() + LONGEST_WAIT_MS;
  while (Date.now() < giveUpAt) {
    const reply = await ask<JoinReply>(`/api/lobbies/${encodeURIComponent(code)}/join`);
    switch (reply.status) {
      case "ready":
        return reply;
      case "not-found":
        throw new LobbyProblem("No match has that code. Check it, or create a new one.");
      case "full":
        throw new LobbyProblem("That match is full.");
      case "starting":
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }
  throw new LobbyProblem("The match took too long to start. Try creating a new one.");
}

async function ask<Reply>(path: string): Promise<Reply> {
  const response = await fetch(path, { method: "POST" }).catch(() => undefined);
  if (!response?.ok) throw new LobbyProblem("Can't reach the game right now. Try again.");
  return (await response.json()) as Reply;
}
