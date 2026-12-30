import type { PlayerState } from "@deadseed/shared/messages";
import type { MatchConnection } from "./connect.ts";

interface Self {
  readonly id: string;
  readonly player: PlayerState;
}

/** Which player is yours. Only your own says which connection it belongs to. */
export function findSelf({ state, sessionId }: MatchConnection): Self | undefined {
  for (const [id, player] of state.players ?? []) {
    if (player.sessionId === sessionId) return { id, player };
  }
  return undefined;
}
