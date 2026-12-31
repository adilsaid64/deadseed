import type { Lobby, LobbyStore } from "../LobbyStore.ts";

export class MemoryLobbyStore implements LobbyStore {
  readonly places: number;
  readonly #lobbies = new Map<string, Lobby>();

  constructor(places: number) {
    this.places = places;
  }

  async add(lobby: Lobby): Promise<boolean> {
    const isTaken = [...this.#lobbies.values()].some(
      ({ code, place }) => code === lobby.code || place === lobby.place,
    );
    if (!isTaken) this.#lobbies.set(lobby.code, lobby);
    return !isTaken;
  }

  async setMatch(code: string, matchId: string): Promise<void> {
    const lobby = this.#lobbies.get(code);
    if (!lobby) throw new Error("That lobby has gone");
    this.#lobbies.set(code, { ...lobby, matchId });
  }

  async find(code: string): Promise<Lobby | undefined> {
    return this.#lobbies.get(code);
  }

  async list(): Promise<readonly Lobby[]> {
    return [...this.#lobbies.values()];
  }

  async remove(code: string): Promise<void> {
    this.#lobbies.delete(code);
  }
}
