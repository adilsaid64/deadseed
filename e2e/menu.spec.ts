import { expect, type WebSocketRoute } from "@playwright/test";
import { createMatch, openGame } from "./players.ts";
import { test } from "./test.ts";

test("the menu fits a phone held either way", async ({ browser }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.route("**/api/player", (route) =>
      route.fulfill({
        json: {
          name: "Wwwwwwwwwwwwwwww",
          stats: {
            matches: 140,
            kills: 35_200,
            deaths: 1290,
            secondsAlive: 442_100,
            bestScore: 1764,
          },
        },
      }),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Deadseed" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Join" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("Dash button")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#stats")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#stats div").last()).toBeInViewport({ ratio: 1 });
    const nameButton = page.getByRole("button", { name: "Name: " });
    // Only there on AWS, where it needs room too.
    await page.locator("#sign-out").evaluate((button) => button.removeAttribute("hidden"));
    await expect(page.locator("#sign-out")).toBeInViewport({ ratio: 1 });
    await expect(nameButton).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/menu-${viewport.width}.png` });
    await nameButton.tap();
    await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/name-${viewport.width}.png` });
    await context.close();
  }
});

test("the tab and a phone's home screen have an icon, new each visit", async ({ page }) => {
  await page.goto("/");
  for (const rel of ["icon", "apple-touch-icon"]) {
    const width = await page.locator(`link[rel="${rel}"]`).evaluate(async (link) => {
      const picture = new Image();
      picture.src = (link as HTMLLinkElement).href;
      await picture.decode();
      return picture.width;
    });
    expect(width).toBe(192);
  }
  const icon = page.locator('link[rel="icon"]');
  const before = (await icon.getAttribute("href")) ?? "";
  await page.reload();
  await expect(icon).not.toHaveAttribute("href", before);
});

test("the menu still works when what goes behind it can't be drawn", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply: (getContext, canvas, [kind, ...rest]) =>
        String(kind).includes("webgl") ? null : Reflect.apply(getContext, canvas, [kind, ...rest]),
    });
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByLabel("Or join with a code")).toBeEditable();
});

test("a link with a broken code still opens a menu you can use", async ({ page }) => {
  await page.goto("/#50%");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByLabel("Or join with a code")).toHaveValue("");
});

test("when a match ends, the menu comes back and the keyboard is yours again", async ({
  browser,
}) => {
  const player = await openGame(browser);
  const { page } = player;
  let connection: WebSocketRoute | undefined;
  await page.routeWebSocket(/sessionId/, (socket) => {
    connection = socket;
    socket.connectToServer();
  });
  await createMatch(player);
  // What the server sends when it closes a match.
  await connection?.close({ code: 4000 });

  const codeBox = page.getByLabel("Or join with a code");
  await expect(page.getByText("You left the match, or it ended.")).toBeVisible();
  await expect(page.locator("#game canvas")).toHaveCount(1);
  await codeBox.fill("AC");
  await codeBox.press("ArrowLeft");
  await codeBox.pressSequentially("B");
  await expect(codeBox).toHaveValue("ABC");
  expect(player.errors).toEqual([]);
});

test("when every match is full you wait for a place, unless you change your mind", async ({
  browser,
}) => {
  const player = await openGame(browser, { viewport: { width: 390, height: 844 } });
  const { page } = player;
  let isFull = true;
  await page.route("**/api/play", (route) =>
    isFull ? route.fulfill({ json: { status: "busy" } }) : route.continue(),
  );
  await page.goto("/");
  const play = page.getByRole("button", { name: "Play", exact: true });
  const stop = page.getByRole("button", { name: "Stop waiting" });
  await play.click();
  await expect(page.getByText("Every match is full.")).toBeVisible();
  await expect(stop).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: "test-results/waiting-for-place.png" });
  await stop.click();
  await expect(stop).toBeHidden();
  await expect(page.locator("#message")).toBeEmpty();

  await play.click();
  await expect(stop).toBeVisible();
  isFull = false;
  // Nothing else to press.
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  expect(player.errors).toEqual([]);
});
