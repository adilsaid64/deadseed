/** What the browser and the lobby service say to each other, locally and on AWS. */

export type CreateReply =
  | { readonly status: "created"; readonly code: string }
  | { readonly status: "busy" }
  /** Each player can have one match running. This is the code of theirs. */
  | { readonly status: "has-one"; readonly code: string };

export type JoinReply =
  /** The match is still starting. Ask again shortly. */
  | { readonly status: "starting" }
  | {
      readonly status: "ready";
      /** Where the match is. Different for every match. */
      readonly address: string;
      /** Sent when connecting. On AWS these carry the access token. */
      readonly protocols: readonly string[];
      readonly seat: Seat;
    }
  | { readonly status: "not-found" }
  | { readonly status: "full" };

/** A place held in a match for one player, as Colyseus describes it. */
export interface Seat {
  readonly name: string;
  readonly sessionId: string;
  readonly roomId: string;
  readonly processId: string;
}
