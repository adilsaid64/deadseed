import type { PlayerProfile, PlayerStats, StatsGained } from "@deadseed/shared/lobby";

/**
 * Remembers everyone who plays, from one match to the next. The lobby reads it and saves names, and
 * matches add to stats. An account is a Cognito id on AWS, but nothing here depends on that.
 */
export interface PlayerStore {
  find(account: string): Promise<PlayerProfile>;
  setName(account: string, name: string): Promise<void>;
  /** Adds to what was there before. */
  addStats(account: string, gained: StatsGained): Promise<void>;
  /** Only kept if it beats their best. */
  saveScore(account: string, score: number): Promise<void>;
}

const NO_STATS: PlayerStats = { matches: 0, kills: 0, deaths: 0, secondsAlive: 0, bestScore: 0 };

/** Fills in whatever hasn't been saved for someone yet. */
export function profileFrom(saved: Partial<PlayerStats> & { name?: string } = {}): PlayerProfile {
  const { name, matches, kills, deaths, secondsAlive, bestScore } = { ...NO_STATS, ...saved };
  return { ...(name && { name }), stats: { matches, kills, deaths, secondsAlive, bestScore } };
}
