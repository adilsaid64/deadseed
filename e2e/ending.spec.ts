import { devices, expect, type Page } from "@playwright/test";
import { SHORT_LOBBY_PORT } from "../playwright.config.ts";
import { openGame } from "./players.ts";
import { test } from "./test.ts";

/** Sends a page to the lobby whose matches end quickly. */
async function useShortMatches(page: Page): Promise<void> {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    url.port = String(SHORT_LOBBY_PORT);
    return route.continue({ url: url.href });
  });
}

test("when time runs out everyone sees who won, and nobody new can join", async ({ browser }) => {
  // Three players, and a whole match.
  test.setTimeout(90_000);
  const desktop = await openGame(browser);
  const phone = await openGame(browser, devices["Pixel 7"], desktop);
  for (const { page } of [desktop, phone]) await useShortMatches(page);
  await desktop.page.goto("/");
  await desktop.page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(desktop.page.locator("#waiting-code")).toHaveText(/\w/);
  const code = await desktop.page.locator("#waiting-code").innerText();
  const join = async (page: Page): Promise<void> => {
    await page.goto("/");
    await page.getByLabel("Or join with a code").fill(code);
    await page.getByRole("button", { name: "Join", exact: true }).click();
  };
  await join(phone.page);
  // Only once both are there, however long that takes, or it could end first.
  await expect(desktop.page.locator("#squads li")).toHaveCount(2);
  await desktop.page.getByRole("button", { name: "Start" }).click();

  for (const { page, errors } of [desktop, phone]) {
    await expect(page.getByRole("heading", { name: "Time's up" })).toBeVisible();
    await expect(page.locator("#results-reason")).toHaveText("There were no other squads to beat.");
    await expect(page.locator("#results-squads li")).toHaveCount(1);
    await expect(page.locator("#hud")).toBeHidden();
    expect(errors).toEqual([]);
  }
  await desktop.page.screenshot({ path: "test-results/results.png" });
  await phone.page.screenshot({ path: "test-results/results-phone.png" });

  const late = await openGame(browser, {}, desktop);
  await useShortMatches(late.page);
  await join(late.page);
  await expect(late.page.locator("#message")).toHaveText("That match has finished.");

  await desktop.page.getByRole("button", { name: "Back to the menu" }).click();
  await expect(desktop.page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(desktop.page.locator("#results")).toBeHidden();
});

test("the scores know who you are when the next match starts the same way", async ({ page }) => {
  await page.goto("/");
  const firstScore = (yourSquad: number): Promise<string | null | undefined> =>
    page.evaluate(async (squad) => {
      const file = "/src/match/Scoreboard.ts";
      const { Scoreboard } = await import(file);
      const game = window as unknown as { scoreboard?: InstanceType<typeof Scoreboard> };
      game.scoreboard ??= new Scoreboard();
      const squads = [{ points: 0 }, { points: 0 }];
      const bases = squads.map((_, holder) => ({ building: holder, holder }));
      game.scoreboard.show({ secondsLeft: 600, squads, bases, roster: new Map() }, squad);
      return document.querySelector("#scores li")?.textContent;
    }, yourSquad);
  expect(await firstScore(0)).toBe("You0");
  expect(await firstScore(1)).toBe("Squad 10");
});
