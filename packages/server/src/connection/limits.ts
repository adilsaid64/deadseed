import { TICKS_PER_SECOND } from "@deadseed/shared";

const PING_EVERY_SECONDS = 3;
const MOST_PINGS_MISSED = 2;
/** After this, a connection has dropped. */
const LONGEST_SILENCE_SECONDS = PING_EVERY_SECONDS * (MOST_PINGS_MISSED + 1);

/** What each connection is allowed. The game's own limits are in its tuning. */
export const limits = {
  pingEverySeconds: PING_EVERY_SECONDS,
  mostPingsMissed: MOST_PINGS_MISSED,
  longestSilenceSeconds: LONGEST_SILENCE_SECONDS,
  /**
   * A player sends an input each tick. When a connection has been stuck, everything since then
   * arrives at once, and they mustn't be cut off for it. The last few seconds are for anything else.
   */
  messagesPerSecond: (LONGEST_SILENCE_SECONDS + 3) * TICKS_PER_SECOND,
  /** Inputs held for one player. Any more are dropped. */
  inputsHeld: 16,
  /**
   * Shots are judged by where the shooter saw things, which is slightly in the past. This is the
   * furthest back they may claim to have been looking, however slow their connection.
   */
  furthestRewindMs: 400,
  /** How long a player's place is kept once they drop out, or close or refresh the page. */
  rejoinSeconds: 60,
  /** A match nobody has joined yet waits longer, for slow browsers. */
  neverJoinedSeconds: 120,
  /** How long everyone can look at the results before the match closes. */
  resultsSeconds: 45,
  /** Counted from when the last player's place has gone. */
  emptySeconds: 20,
} as const;
