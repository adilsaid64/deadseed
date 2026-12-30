export const logging = { retention: "1 day" } as const;

/** What our Lambda functions have in common. */
export const functionDefaults = {
  runtime: "nodejs22.x",
  architecture: "arm64",
  logging,
} as const;
