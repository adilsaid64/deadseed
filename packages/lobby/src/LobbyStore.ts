export interface Lobby {
  readonly code: string;
  readonly ticketSecret: string;
  /** Which of the numbered places it has, counting from 1. */
  readonly place: number;
  /** When its match was asked for, in milliseconds. */
  readonly askedAt: number;
  /** Missing while the match is still being asked for. */
  readonly matchId?: string | undefined;
}

/**
 * Remembers lobbies. Each has a match and one of a few numbered places, so the number of places caps
 * what this can cost.
 */
export interface LobbyStore {
  readonly places: number;
  /**
   * Remembers a lobby and returns true, unless something else has its code or its place. It must
   * check and save in one step, so that only one can win when lots of people ask at once.
   */
  add(lobby: Lobby): Promise<boolean>;
  /** Fails if the lobby has gone. */
  setMatch(code: string, matchId: string): Promise<void>;
  find(code: string): Promise<Lobby | undefined>;
  list(): Promise<readonly Lobby[]>;
  remove(code: string): Promise<void>;
}
