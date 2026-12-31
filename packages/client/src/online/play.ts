import { connectToMatch, type MatchConnection } from "./connect.ts";
import { findMatch, NoWayIn } from "./lobby.ts";

/** Between looks for a place, when every match is full. */
const LOOK_AGAIN_MS = 5000;

export interface JoinedMatch {
  readonly code: string;
  readonly room: MatchConnection;
}

interface Search {
  /** The code of a match to try before any other, such as a friend's. */
  readonly first: string | undefined;
  /** Stops looking for a place. */
  readonly signal: AbortSignal;
  /** Called with true when there is no place yet, and with false once one turns up. */
  readonly onWaiting: (isWaiting: boolean) => void;
}

/** Joins whichever match has room, however long that takes. Nothing if they gave up first. */
export async function joinAnyMatch({
  first,
  signal,
  onWaiting,
}: Search): Promise<JoinedMatch | undefined> {
  const friends = first && (await connectIfOpen(first));
  if (friends) return { code: first, room: friends };
  while (!signal.aborted) {
    const code = await findMatch();
    if (signal.aborted) return undefined;
    onWaiting(!code);
    const room = code && (await connectIfOpen(code));
    if (room) return { code, room };
    await pause(LOOK_AGAIN_MS, signal);
  }
  return undefined;
}

/** Others may have been sent there at the same moment and filled it up, or it may have ended. */
async function connectIfOpen(code: string): Promise<MatchConnection | undefined> {
  try {
    return await connectToMatch(code);
  } catch (error) {
    if (error instanceof NoWayIn) return undefined;
    throw error;
  }
}

/** Ends early if they give up. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish);
  });
}
