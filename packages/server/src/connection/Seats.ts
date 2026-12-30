import { randomBytes } from "node:crypto";
import type { Client } from "@colyseus/core";
import { CloseReason } from "@deadseed/shared/messages";

/** One account's place in the match, whichever connection they are playing through. */
export interface Seat {
  readonly account: string;
  /** Who they are in the game. Made up, so nobody else learns anything about their account. */
  readonly playerId: string;
  readonly client: Client;
}

interface HeldSeat extends Seat {
  client: Client;
  /** Set while their connection is gone, but might come back. Gives up on it. */
  stopWaiting?: (() => void) | undefined;
}

/** Who is in the match. Each account has one seat, and one connection in it at a time. */
export class Seats {
  readonly #byAccount = new Map<string, HeldSeat>();
  readonly #most: number;

  constructor(most: number) {
    this.#most = most;
  }

  /**
   * Gives an account its seat. If it already has one, the new connection takes over from the old, so
   * they carry on as the same player. Returns nothing if there is no seat left.
   */
  take(account: string, client: Client): Seat | undefined {
    const seat = this.#byAccount.get(account);
    if (seat) {
      const { client: previous, stopWaiting } = seat;
      seat.client = client;
      seat.stopWaiting = undefined;
      if (stopWaiting) stopWaiting();
      else previous.leave(CloseReason.PlayingElsewhere);
      return seat;
    }
    if (this.#byAccount.size >= this.#most) return undefined;
    const added: HeldSeat = { account, playerId: randomBytes(6).toString("base64url"), client };
    this.#byAccount.set(account, added);
    return added;
  }

  has(account: string): boolean {
    return this.#byAccount.has(account);
  }

  /** The seat a connection is in, unless another has taken over from it. */
  of(client: Client): Seat | undefined {
    return this.#find(client);
  }

  /** Keeps a seat for a connection that dropped, until it comes back or another takes over. */
  hold(client: Client, stopWaiting: () => void): void {
    const seat = this.#find(client);
    if (seat) seat.stopWaiting = stopWaiting;
  }

  /** The same connection is back, though Colyseus has a new object for it. */
  resume(client: Client): Seat | undefined {
    const seat = this.#find(client);
    if (!seat) return undefined;
    seat.client = client;
    seat.stopWaiting = undefined;
    return seat;
  }

  /** The connection a player is using. */
  sessionOf(playerId: string): string {
    const seat = this.all().find((each) => each.playerId === playerId);
    if (!seat) throw new Error("That player has no seat");
    return seat.client.sessionId;
  }

  all(): readonly Seat[] {
    return [...this.#byAccount.values()];
  }

  free({ account }: Seat): void {
    this.#byAccount.delete(account);
  }

  #find({ sessionId }: Client): HeldSeat | undefined {
    return [...this.#byAccount.values()].find(({ client }) => client.sessionId === sessionId);
  }
}
