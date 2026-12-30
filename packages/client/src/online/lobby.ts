import type { CreateReply, JoinReply } from "@deadseed/shared/lobby";
import { signIn } from "./signIn.ts";

type ReadyReply = Extract<JoinReply, { status: "ready" }>;

/** A problem to show the player, in words they can act on. */
export class LobbyProblem extends Error {}

const POLL_MS = 400;
const LONGEST_WAIT_MS = 60_000;

export async function createLobby(): Promise<string> {
  const reply = await ask<CreateReply>("/api/lobbies");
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
  const headers = await signIn.headers();
  const response = await fetch(path, { method: "POST", headers }).catch(() => undefined);
  if (response?.status === 401) {
    await signIn.forget();
    throw new LobbyProblem("Sign in again to keep playing.");
  }
  if (!response?.ok) throw new LobbyProblem("Can't reach the game right now. Try again.");
  return (await response.json()) as Reply;
}
