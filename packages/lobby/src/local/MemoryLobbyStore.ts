import type { AddResult, Lobby, LobbyStore } from "../LobbyStore.ts";

export class MemoryLobbyStore implements LobbyStore {
  readonly #lobbies = new Map<string, Lobby>();
  readonly #mostLobbies: number;

  constructor(mostLobbies: number) {
    this.#mostLobbies = mostLobbies;
  }

  async add(lobby: Lobby): Promise<AddResult> {
    if (this.#lobbies.has(lobby.code)) return { status: "code-taken" };
    const own = lobby.owner && [...this.#lobbies.values()].find((l) => l.owner === lobby.owner);
    if (own) return { status: "has-one", code: own.code };
    if (this.#lobbies.size >= this.#mostLobbies) return { status: "busy" };
    this.#lobbies.set(lobby.code, lobby);
    return { status: "added" };
  }

  async setMatch(code: string, matchId: string): Promise<void> {
    const lobby = this.#lobbies.get(code);
    if (lobby) this.#lobbies.set(code, { ...lobby, matchId });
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
