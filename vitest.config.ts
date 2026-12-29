import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // GitHub's machines can be several times slower than ours.
    testTimeout: 30_000,
    include: ["packages/*/src/**/*.test.ts"],
  },
});
