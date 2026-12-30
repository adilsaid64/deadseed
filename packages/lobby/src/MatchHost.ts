/** Where matches run: processes on this machine, or MicroVMs on AWS. */
export interface MatchHost {
  /** Starts one match and returns its id, without waiting for it to be ready. */
  start(startMessage: string): Promise<string>;
  /** Shuts a match down, for one that nobody will ever be able to join. */
  stop(matchId: string): Promise<void>;
  state(matchId: string): Promise<"starting" | "ready" | "over">;
  /** How to reach a match that is ready. */
  reach(matchId: string): Promise<MatchAddress>;
}

export interface MatchAddress {
  readonly address: string;
  /** For the lobby's own requests to the match. */
  readonly headers: Readonly<Record<string, string>>;
  /** For browsers, which can't set headers when connecting. */
  readonly protocols: readonly string[];
}
