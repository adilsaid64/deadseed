export interface Lobby {
  readonly code: string;
  readonly matchId: string;
  readonly ticketSecret: string;
}

/** Remembers lobby codes. In memory here; DynamoDB on AWS. */
export interface LobbyStore {
  /**
   * Remembers a lobby, or returns false if its code is taken. It must check and save in one step, so
   * that two lobbies can't take the same code at the same moment.
   */
  add(lobby: Lobby): Promise<boolean>;
  find(code: string): Promise<Lobby | undefined>;
}

export class MemoryLobbyStore implements LobbyStore {
  readonly #lobbies = new Map<string, Lobby>();

  async add(lobby: Lobby): Promise<boolean> {
    if (this.#lobbies.has(lobby.code)) return false;
    this.#lobbies.set(lobby.code, lobby);
    return true;
  }

  async find(code: string): Promise<Lobby | undefined> {
    return this.#lobbies.get(code);
  }
}
