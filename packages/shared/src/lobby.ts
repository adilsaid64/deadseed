/** What the browser and the lobby service say to each other, locally and on AWS. */

/** Where to play: a match with room in it, or a new one if there was none. */
export type PlayReply =
  | { readonly status: "found"; readonly code: string }
  /** As many matches are running as are allowed, and none has room. */
  | { readonly status: "busy" };

/** What someone has done in every match they have played, added together. */
export interface PlayerStats {
  readonly matches: number;
  readonly kills: number;
  readonly deaths: number;
  readonly secondsAlive: number;
  /** The most points that a squad of theirs has earned in one match, while they were in it. */
  readonly bestScore: number;
}

/** What a match adds to someone's stats. */
export type StatsGained = Omit<PlayerStats, "bestScore">;

/** What the game knows about someone, for them alone. */
export interface PlayerProfile {
  /** Missing until they pick one. */
  readonly name?: string;
  readonly stats: PlayerStats;
}

export type RenameReply =
  { readonly status: "saved"; readonly name: string } | { readonly status: "not-allowed" };

/** What others see until someone picks a name. */
export const UNNAMED = "Survivor";
export const NAME_LENGTH = { least: 2, most: 16 } as const;
/** Cognito enforces this. Length matters far more than odd symbols do. */
export const SHORTEST_PASSWORD = 12;

/** Tidies a name someone typed. Nothing if it can't be used. */
export function readName(typed: unknown): string | undefined {
  if (typeof typed !== "string") return undefined;
  const name = typed.normalize("NFC").trim().replace(/\s+/g, " ");
  const { least, most } = NAME_LENGTH;
  if (name.length < least || name.length > most) return undefined;
  return /^[\p{L}\p{M}\p{N} _'-]+$/u.test(name) ? name : undefined;
}

/**
 * Who is asking, when playing on your own machine, where there is no signing in. Ignored on AWS,
 * which only believes Cognito.
 */
export const LOCAL_PLAYER_HEADER = "x-local-player";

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
  | { readonly status: "not-found" };

/** A place held in a match for one player, as Colyseus describes it. */
export interface Seat {
  readonly name: string;
  readonly sessionId: string;
  readonly roomId: string;
  readonly processId: string;
}
