import { pickFrom, tuning } from "@deadseed/shared";
import { type MatchState, MemberState } from "@deadseed/shared/messages";

const { mostPlayers, squads, squadSize } = tuning.match;

/** Who is in the match, and in which squad. */
export class Roster {
  readonly #state: MatchState;
  /** Those whose connection has dropped, but who may be back. */
  readonly #away = new Set<string>();

  constructor(state: MatchState) {
    this.#state = state;
    state.host = "";
  }

  get isEmpty(): boolean {
    return this.#state.roster.size === 0;
  }

  get ids(): string[] {
    return [...this.#state.roster.keys()];
  }

  add(id: string, name: string): MemberState {
    const member = new MemberState().assign({
      name,
      squad: this.#squadWithRoom(),
      coat: this.#freeCoat(),
    });
    this.#state.roster.set(id, member);
    this.#settleHost();
    return member;
  }

  remove(id: string): void {
    this.#state.roster.delete(id);
    this.#away.delete(id);
    this.#settleHost();
  }

  /** For when their connection drops, and when it is back. */
  setAway(id: string, isAway: boolean): void {
    if (isAway) this.#away.add(id);
    else this.#away.delete(id);
    this.#settleHost();
  }

  /** Does nothing if there is no such squad, or it is full. */
  changeSquad(id: string, squad: number): void {
    const member = this.#state.roster.get(id);
    const isReal = Number.isInteger(squad) && squad >= 0 && squad < squads;
    if (member && isReal && this.#sizeOf(squad) < squadSize) member.squad = squad;
  }

  squadOf(id: string): number {
    const member = this.#state.roster.get(id);
    if (!member) throw new Error("They aren't in this match");
    return member.squad;
  }

  /**
   * The first to arrive is the host, until they leave or drop out. Then it is whoever has been here
   * longest, so there is always someone who can start the match.
   */
  #settleHost(): void {
    const here = this.ids.filter((id) => !this.#away.has(id));
    if (!here.includes(this.#state.host)) this.#state.host = here[0] ?? "";
  }

  /** The fullest with room, so people are together until they choose not to be. */
  #squadWithRoom(): number {
    return Array.from({ length: squads }, (_, squad) => squad)
      .filter((squad) => this.#sizeOf(squad) < squadSize)
      .reduce((best, next) => (this.#sizeOf(next) > this.#sizeOf(best) ? next : best));
  }

  #sizeOf(squad: number): number {
    return [...this.#state.roster.values()].filter((member) => member.squad === squad).length;
  }

  /** Picked at random, so a coat says nothing about when someone joined. */
  #freeCoat(): number {
    const taken = new Set([...this.#state.roster.values()].map(({ coat }) => coat));
    const all = Array.from({ length: mostPlayers }, (_, coat) => coat);
    return pickFrom(
      all.filter((coat) => !taken.has(coat)),
      Math.random(),
    );
  }
}
