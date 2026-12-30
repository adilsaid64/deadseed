import { expect, test } from "@playwright/test";

test("the menu fits a phone held either way", async ({ browser }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Deadseed" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Join" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("Dash button")).toBeInViewport({ ratio: 1 });
    await context.close();
  }
});

test("the menu still works when what goes behind it can't be drawn", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply: (getContext, canvas, [kind, ...rest]) =>
        String(kind).includes("webgl") ? null : Reflect.apply(getContext, canvas, [kind, ...rest]),
    });
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Create a match" })).toBeVisible();
  await expect(page.getByLabel("Or join with a code")).toBeEditable();
});
