export interface Lobby {
  readonly code: string;
  readonly matchId: string;
  readonly ticketSecret: string;
}

/** Remembers lobby codes. In memory here; DynamoDB on AWS. */
export interface LobbyStore {
  save(lobby: Lobby): Promise<void>;
  find(code: string): Promise<Lobby | undefined>;
}

export class MemoryLobbyStore implements LobbyStore {
  readonly #lobbies = new Map<string, Lobby>();

  async save(lobby: Lobby): Promise<void> {
    this.#lobbies.set(lobby.code, lobby);
  }

  async find(code: string): Promise<Lobby | undefined> {
    return this.#lobbies.get(code);
  }
}
