/** Where a match server listens on AWS. The lobby and `infra` use these too. */
export const ports = {
  game: 8080,
  /** On its own port, which players' passes don't open. Whoever reaches it controls the match. */
  lifecycle: 9000,
} as const;
