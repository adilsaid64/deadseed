/** What keeps the bill small. */
export const limits = {
  /** Matches running at the same moment, across everyone. Each player can only have one. */
  mostMatches: 3,
  /** AWS shuts a match down after this, even if something has gone wrong with it. */
  mostMinutes: 30,
  /** The alert email goes out as spending gets close to this. It doesn't stop the spending. */
  monthlyBudgetInDollars: 10,
} as const;

export type Limits = typeof limits;
