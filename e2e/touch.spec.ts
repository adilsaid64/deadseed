import { type CDPSession, expect } from "@playwright/test";
import { debug, openGame, waitForMatch } from "./players.ts";
import { test } from "./test.ts";

interface Thumb {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** Playwright can only tap with one finger, so this asks the browser directly. */
async function touch(phone: CDPSession, type: "Start" | "Move" | "End", thumbs: Thumb[]) {
  await phone.send("Input.dispatchTouchEvent", { type: `touch${type}`, touchPoints: thumbs });
}

for (const [held, viewport] of [
  ["sideways", { width: 844, height: 390 }],
  ["upright", { width: 390, height: 844 }],
] as const) {
  test(`a phone held ${held} can move, aim, shoot and dash`, async ({ browser }) => {
    const player = await openGame(browser, { viewport, isMobile: true, hasTouch: true });
    const { page } = player;
    const phone = await page.context().newCDPSession(page);
    await page.goto("/");
    await expect(page.getByText("Right thumb")).toBeVisible();
    await page.screenshot({ path: `test-results/phone-${held}-menu.png` });
    await page.getByRole("button", { name: "Play", exact: true }).tap();
    const startButton = page.getByRole("button", { name: "Start" });
    await expect(startButton).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/phone-${held}-waiting.png` });
    await startButton.tap();
    await waitForMatch(player);
    const dash = page.getByRole("button", { name: "Dash" });
    await expect(dash).toBeInViewport({ ratio: 1 });
    const minimap = await page.locator("#minimap").boundingBox();
    expect((minimap?.x ?? 0) + (minimap?.width ?? 0)).toBe(viewport.width - 16);
    await page.screenshot({ path: `test-results/phone-${held}.png` });

    // Phones start closer in than a computer would. The buttons do nothing else, and are remembered.
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    const zoomOut = page.getByRole("button", { name: "Zoom out" });
    for (const button of [zoomIn, zoomOut]) await expect(button).toBeInViewport({ ratio: 1 });
    const { zoom, shots: shotsBefore } = await debug(page);
    await zoomIn.tap();
    await expect.poll(async () => (await debug(page)).zoom / zoom).toBeCloseTo(1.5 / 1.25);
    expect(await page.evaluate(() => localStorage.getItem("zoom"))).toBe("1.5");
    await page.screenshot({ path: `test-results/phone-${held}-closer.png` });
    await zoomOut.tap();
    await expect.poll(async () => (await debug(page)).zoom).toBeCloseTo(zoom);
    expect((await debug(page)).shots).toBe(shotsBefore);

    const [y, leftX, rightX] = [viewport.height - 120, 90, viewport.width - 90];
    const left: Thumb = { id: 1, x: leftX, y };
    const right: Thumb = { id: 2, x: rightX, y };
    const pushedLeft = { ...left, x: leftX - 60, y: y - 25 };

    // A small push of the right thumb only turns you. All the way shoots too.
    await touch(phone, "Start", [right]);
    await touch(phone, "Move", [{ ...right, y: y - 22 }]);
    await expect.poll(async () => (await debug(page)).self.aim).toBeCloseTo(-Math.PI / 2, 1);
    expect((await debug(page)).shots).toBe(0);
    await touch(phone, "Move", [{ ...right, y: y - 60 }]);
    await expect.poll(async () => (await debug(page)).shots).toBeGreaterThan(1);

    // Letting go stops the shooting, and leaves you facing the same way.
    await touch(phone, "End", []);
    await page.waitForTimeout(400);
    const { shots } = await debug(page);
    await page.waitForTimeout(400);
    const rested = await debug(page);
    expect(rested.shots).toBe(shots);
    expect(rested.self.aim).toBeCloseTo(-Math.PI / 2, 1);

    // Before walking anywhere, because you can't dash in water.
    await expect(dash).toHaveAttribute("aria-disabled", "false");
    await dash.tap();
    await expect(dash).toHaveAttribute("aria-disabled", "true");
    await expect.poll(async () => (await debug(page)).dashCooldownTicks).toBeGreaterThan(0);

    // The left thumb moves you, and you look where you are going, unless the right one aims.
    await page.waitForTimeout(400);
    const start = await debug(page);
    await touch(phone, "Start", [left]);
    await touch(phone, "Move", [pushedLeft]);
    await expect
      .poll(async () => (await debug(page)).self.aim)
      .toBeCloseTo(Math.atan2(-25, -60), 1);
    await touch(phone, "Start", [pushedLeft, right]);
    await touch(phone, "Move", [pushedLeft, { ...right, y: y - 60 }]);
    await expect.poll(async () => (await debug(page)).self.aim).toBeCloseTo(-Math.PI / 2, 1);
    await expect
      .poll(async () => {
        const { self } = await debug(page);
        return Math.hypot(self.x - start.self.x, self.y - start.self.y);
      })
      .toBeGreaterThan(20);
    await page.screenshot({ path: `test-results/phone-${held}-shooting.png` });
    await touch(phone, "End", []);

    expect((await debug(page)).drift).toBeLessThan(1);
    expect(player.errors).toEqual([]);
  });
}
