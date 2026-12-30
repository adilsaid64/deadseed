/** What each connection is allowed. The game's own limits are in its tuning. */
export const limits = {
  /** A player sends 30 inputs a second. The rest is room for a burst after a slow connection. */
  messagesPerSecond: 150,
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
