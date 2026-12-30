export interface Lobby {
  readonly code: string;
  readonly ticketSecret: string;
  /** Who made it. Nobody in particular when playing locally, where there is no signing in. */
  readonly owner: string | undefined;
  /** Missing while the match is still being asked for. */
  readonly matchId?: string | undefined;
}

export type AddResult =
  | { readonly status: "added" }
  | { readonly status: "code-taken" }
  /** As many matches are running as are allowed. */
  | { readonly status: "busy" }
  | { readonly status: "has-one"; readonly code: string };

/**
 * Remembers lobbies, and limits how many there can be. Every lobby has a match, so that limit caps
 * what this can cost.
 */
export interface LobbyStore {
  /**
   * Remembers a lobby, unless its code is taken, its owner already has one, or there are too many.
   * It must check and save in one step, so the limits hold even when lots of people ask at once.
   */
  add(lobby: Lobby): Promise<AddResult>;
  setMatch(code: string, matchId: string): Promise<void>;
  find(code: string): Promise<Lobby | undefined>;
  list(): Promise<readonly Lobby[]>;
  remove(code: string): Promise<void>;
}
