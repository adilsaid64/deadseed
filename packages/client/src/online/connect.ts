import { Client, type Room } from "@colyseus/sdk";
import type { Seat } from "@deadseed/shared/lobby";
import { MatchState } from "@deadseed/shared/messages";
import { joinLobby } from "./lobby.ts";
import { useSubprotocols } from "./subprotocols.ts";

export type MatchConnection = Room<unknown, MatchState>;

const KEEP_TRYING_MS = 6000;
const RETRY_MS = 200;

/** The only place that connects to a match. Where it is, and how to get in, come from the lobby. */
export async function connectToMatch(code: string): Promise<MatchConnection> {
  const { address, protocols, seat } = await joinLobby(code);
  useSubprotocols(address, protocols);
  const room = await takeSeat(address, seat);
  await waitForSelf(room);
  return room;
}

/** A match that has only just started can't always be reached yet, so this keeps trying briefly. */
async function takeSeat(address: string, seat: Seat): Promise<MatchConnection> {
  const giveUpAt = Date.now() + KEEP_TRYING_MS;
  while (true) {
    try {
      return await new Client(address).consumeSeatReservation<MatchState>(seat, MatchState);
    } catch (error) {
      if (Date.now() > giveUpAt) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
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
