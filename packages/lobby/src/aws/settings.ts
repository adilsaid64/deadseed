/** What `infra/lobby.ts` tells the function. */
export interface AwsSettings {
  readonly lobbyTable: string;
  readonly playersTable: string;
  readonly image: string;
  readonly executionRole: string;
  readonly logGroup: string;
  readonly connectors: { readonly ingress: string; readonly egress: string };
  readonly mostMatches: number;
  readonly mostMinutes: number;
}

type Environment = Readonly<Record<string, string | undefined>>;

/** Refuses to start if anything is missing, instead of failing later or running without a limit. */
export function readSettings(environment: Environment): AwsSettings {
  const text = (name: string): string => {
    const value = environment[name];
    if (!value) throw new Error(`${name} isn't set`);
    return value;
  };
  const count = (name: string): number => {
    const value = Number(text(name));
    if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a whole number`);
    return value;
  };
  return {
    lobbyTable: text("LOBBY_TABLE"),
    playersTable: text("PLAYERS_TABLE"),
    image: text("MATCH_IMAGE"),
    executionRole: text("MATCH_ROLE"),
    logGroup: text("MATCH_LOG_GROUP"),
    connectors: { ingress: text("MATCH_INGRESS"), egress: text("MATCH_EGRESS") },
    mostMatches: count("MOST_MATCHES"),
    mostMinutes: count("MOST_MINUTES"),
  };
}
