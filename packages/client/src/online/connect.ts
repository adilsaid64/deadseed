import { Client, type Room, ServerError } from "@colyseus/sdk";
import type { Seat } from "@deadseed/shared/lobby";
import { CloseReason, MatchState } from "@deadseed/shared/messages";
import { joinLobby, LobbyProblem } from "./lobby.ts";
import { hasArrived } from "./self.ts";
import { useSubprotocols } from "./subprotocols.ts";

export type MatchConnection = Room<unknown, MatchState>;

const KEEP_TRYING_MS = 6000;
const RETRY_MS = 200;
const LONGEST_WAIT_FOR_NEWS_MS = 5000;
/** Why a match can turn you away, in words. */
const REFUSALS: Readonly<Record<number, string>> = {
  [CloseReason.Full]: "That match is full.",
  [CloseReason.Over]: "That match has finished.",
};
/** What browsers call a connection that broke without a reason. */
const NO_REASON_GIVEN = 1006;

/** The only place that connects to a match. Where it is, and how to get in, come from the lobby. */
export async function connectToMatch(code: string): Promise<MatchConnection> {
  const { address, protocols, seat } = await joinLobby(code);
  useSubprotocols(address, protocols);
  const room = await takeSeat(address, seat);
  try {
    await waitForSelf(room);
  } catch (error) {
    void room.leave();
    throw error;
  }
  return room;
}

/** A match that has only just started can't always be reached yet, so this keeps trying briefly. */
async function takeSeat(address: string, seat: Seat): Promise<MatchConnection> {
  const giveUpAt = Date.now() + KEEP_TRYING_MS;
  while (true) {
    try {
      return await new Client(address).consumeSeatReservation<MatchState>(seat, MatchState);
    } catch (error) {
      const reason = reasonFor(error);
      const refusal = reason && REFUSALS[reason];
      if (refusal) throw new LobbyProblem(refusal);
      if (reason || Date.now() > giveUpAt) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
}

/** A match that turns someone away says why. One that can't be reached says nothing. */
function reasonFor(error: unknown): number | undefined {
  if (!(error instanceof ServerError) || error.code === NO_REASON_GIVEN) return undefined;
  return error.code;
}

/** Joining finishes just before the first news of the match arrives. */
function waitForSelf(room: MatchConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      clearTimeout(timer);
      room.onStateChange.remove(check);
      room.onLeave.remove(fail);
    };
    const check = (): void => {
      if (!hasArrived(room)) return;
      stop();
      resolve();
    };
    const fail = (): void => {
      stop();
      reject(new Error("The match went quiet"));
    };
    const timer = setTimeout(fail, LONGEST_WAIT_FOR_NEWS_MS);
    room.onStateChange(check);
    room.onLeave(fail);
    check();
  });
}
