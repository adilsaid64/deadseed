import { defineConfig } from "@playwright/test";

const LOBBY_PORT = 28_081;
/** Its matches last only a few seconds. */
export const SHORT_LOBBY_PORT = 28_082;
const GAME_PORT = 25_173;
/** The same game, set up the way it is on AWS, where players sign in. */
export const SIGN_IN_PORT = 25_174;
/** Nothing is really there. The tests answer for it. */
export const COGNITO = "https://cognito.test";

/** Two real browsers against the real lobby and match servers, with a slow connection. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // GitHub's machines are slow at drawing the game, so they run one test at a time.
  workers: process.env.CI ? 1 : 2,
  expect: { timeout: 10_000 },
  timeout: 45_000,
  use: { baseURL: `http://localhost:${GAME_PORT}`, viewport: { width: 960, height: 600 } },
  webServer: [
    {
      command: "pnpm --filter @deadseed/lobby exec tsx src/local/main.ts",
      // Finished matches wait a while for their players to come back, so there is room for every test.
      env: { LOBBY_PORT: String(LOBBY_PORT), ADDED_DELAY_MS: "100", MOST_MATCHES: "32" },
      port: LOBBY_PORT,
    },
    {
      command: "pnpm --filter @deadseed/lobby exec tsx src/local/main.ts",
      env: { LOBBY_PORT: String(SHORT_LOBBY_PORT), MATCH_SECONDS: "8" },
      port: SHORT_LOBBY_PORT,
    },
    {
      command: `pnpm --filter @deadseed/client exec vite --port ${GAME_PORT} --strictPort`,
      env: { LOBBY_PORT: String(LOBBY_PORT), VITE_CACHE_DIR: "node_modules/.vite-tests" },
      port: GAME_PORT,
    },
    {
      command: `pnpm --filter @deadseed/client exec vite --port ${SIGN_IN_PORT} --strictPort`,
      env: {
        LOBBY_PORT: String(LOBBY_PORT),
        VITE_CACHE_DIR: "node_modules/.vite-sign-in-tests",
        VITE_SIGN_IN_ISSUER: `${COGNITO}/players`,
        VITE_SIGN_IN_CLIENT: "the-game",
      },
      port: SIGN_IN_PORT,
    },
  ],
});
