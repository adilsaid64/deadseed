export const limits = {
  mostPlayers: 12,
  /** A player sends 30 inputs a second. The rest is room for a burst after a slow connection. */
  messagesPerSecond: 150,
  /** Inputs held for one player. Any more are dropped. */
  inputsHeld: 16,
  /** How many missed ticks a player may catch up on. More would let a cheat save up and jump. */
  catchUpTicks: 5,
  /** How long a dropped player's place is kept. */
  rejoinSeconds: 20,
  /** A match nobody has joined yet waits longer, for slow browsers. */
  neverJoinedSeconds: 120,
  emptySeconds: 60,
} as const;
