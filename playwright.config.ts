import { defineConfig } from "@playwright/test";

const LOBBY_PORT = 28_081;
const GAME_PORT = 25_173;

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
      env: { LOBBY_PORT: String(LOBBY_PORT), ADDED_DELAY_MS: "100", MOST_MATCHES: "16" },
      port: LOBBY_PORT,
    },
    {
      command: `pnpm --filter @deadseed/client exec vite --port ${GAME_PORT} --strictPort`,
      env: { LOBBY_PORT: String(LOBBY_PORT), VITE_CACHE_DIR: "node_modules/.vite-tests" },
      port: GAME_PORT,
    },
  ],
});
