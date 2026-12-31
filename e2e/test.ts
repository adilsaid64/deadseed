import { test as base } from "@playwright/test";

/**
 * Closes everything a test opened, however it ended. Pages left behind go on drawing the game, and
 * slow the next test down so much that it can fail.
 */
export const test = base.extend<{ tidyUp: undefined }>({
  tidyUp: [
    async ({ browser }, use) => {
      await use(undefined);
      await Promise.all(browser.contexts().map((context) => context.close()));
    },
    { auto: true },
  ],
});
