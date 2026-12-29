/** Where matches run. One version uses processes on this machine; another will use AWS MicroVMs. */
export interface MatchHost {
  /** Starts one match and returns its id, without waiting for it to be ready. */
  start(startMessage: string): Promise<string>;
  state(matchId: string): Promise<"starting" | "ready" | "over">;
  /** How many matches are using resources right now. */
  countRunning(): Promise<number>;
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
