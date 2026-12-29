import { Client, type Room } from "@colyseus/sdk";
import { MatchState } from "@deadseed/shared/messages";
import { joinLobby } from "./lobby.ts";
import { useSubprotocols } from "./subprotocols.ts";

export type MatchConnection = Room<unknown, MatchState>;

/** The only place that connects to a match. Where it is, and how to get in, come from the lobby. */
export async function connectToMatch(code: string): Promise<MatchConnection> {
  const { address, protocols, seat } = await joinLobby(code);
  useSubprotocols(address, protocols);
  const room = await new Client(address).consumeSeatReservation<MatchState>(seat, MatchState);
  await waitForSelf(room);
  return room;
}

/** Joining finishes just before the first news of the match arrives. */
function waitForSelf(room: MatchConnection): Promise<void> {
  return new Promise((resolve) => {
    const check = (): void => {
      if (!room.state.players?.has(room.sessionId)) return;
      room.onStateChange.remove(check);
      resolve();
    };
    room.onStateChange(check);
    check();
  });
}
