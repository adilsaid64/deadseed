/** Where matches run. One version uses processes on this machine; another will use AWS MicroVMs. */
export interface MatchHost {
  /**
   * Starts one match and returns its id, without waiting for it to be ready. Returns nothing if too
   * many are running. That limit caps what this can cost, so it must hold even when lots of people
   * ask at the same moment.
   */
  start(startMessage: string): Promise<string | undefined>;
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
