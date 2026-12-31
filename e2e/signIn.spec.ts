import { expect, type Page } from "@playwright/test";
import { SIGN_IN_PORT } from "../playwright.config.ts";
import { CODE, FakeCognito } from "./fakeCognito.ts";
import { test } from "./test.ts";

const HOME = `http://localhost:${SIGN_IN_PORT}/`;
const [EMAIL, PASSWORD] = ["ann@example.com", "four random words here"];

/** The game as it is on AWS, for someone called Ann. */
async function openMenu(page: Page, address = HOME) {
  const cognito = new FakeCognito();
  await cognito.answerFor(page.context());
  const player: { name?: string } = {};
  await page.route("**/api/player", (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer anns-pass");
    if (request.method() === "PUT") {
      player.name = (request.postDataJSON() as { name: string }).name;
      return route.fulfill({ json: { status: "saved", name: player.name } });
    }
    const stats = { matches: 4, kills: 52, deaths: 9, secondsAlive: 4210, bestScore: 310 };
    return route.fulfill({ json: { ...player, stats } });
  });
  await page.goto(address);
  const box = page.locator("#account-dialog");
  const fill = async (fields: Record<string, string>): Promise<void> => {
    for (const [label, typed] of Object.entries(fields)) {
      await box.getByLabel(label, { exact: true }).fill(typed);
    }
  };
  const press = (name: string) => box.getByRole("button", { name, exact: true }).click();
  return { cognito, player, box, fill, press };
}

test("you make an account in the game, and still have the code you were sent", async ({ page }) => {
  const { box, fill, press, cognito } = await openMenu(page, `${HOME}#ABCDE`);
  const create = page.getByRole("button", { name: "Create a match" });
  await expect(page.getByRole("button", { name: "Sign in to play" })).toBeVisible();
  await expect(create).toBeHidden();
  await expect(page.getByLabel("Or join with a code")).toBeHidden();
  await page.screenshot({ path: "test-results/signed-out.png" });

  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(box.getByRole("heading")).toHaveText("Create an account");
  await fill({ Email: " Ann@Example.com", Password: "too short" });
  await press("Create account");
  // The browser itself says why.
  expect(cognito.asked).toEqual([]);
  await fill({ Password: PASSWORD });
  await page.screenshot({ path: "test-results/sign-up.png" });
  await press("Create account");
  await expect(box.getByRole("heading")).toHaveText("Check your email");
  expect([...cognito.accounts.keys()]).toEqual([EMAIL]);
  await expect(box.getByLabel("Code from the email")).toBeFocused();

  await fill({ "Code from the email": "999999" });
  await press("Confirm");
  await expect(box.getByRole("alert")).toHaveText("That code isn't right. Check the newest email.");
  await page.screenshot({ path: "test-results/sign-up-code.png" });
  await press("Send another code");
  await fill({ "Code from the email": CODE });
  await press("Confirm");
  await expect(box).toBeHidden();

  await expect(page.getByLabel("Or join with a code")).toHaveValue("ABCDE");
  await expect(page).toHaveURL(`${HOME}#ABCDE`);
  await expect(page.locator("#stats")).toContainText("52");
  await expect(page.locator("#stat-alive")).toHaveText("1h 10m");

  // Newcomers are asked for a name, once.
  const naming = page.locator("#name-dialog");
  await naming.getByRole("textbox").fill("Ann");
  await naming.getByRole("button", { name: "Save" }).click();
  await expect(naming).toBeHidden();
  await expect(page.getByRole("button", { name: "Name: Ann" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Name: Ann" })).toBeVisible();
  await expect(naming).toBeHidden();
});

test("you stay signed in until you sign out, or the lobby turns you away", async ({ page }) => {
  const { cognito, player, box, fill, press } = await openMenu(page);
  player.name = "Ann";
  cognito.accounts.set(EMAIL, { password: PASSWORD, status: "ready" });
  // Each pass has run out by the time it is next needed.
  cognito.passSeconds = 1;
  let status = 200;
  await page.route("**/api/lobbies", (route) =>
    route.fulfill({ status, json: { status: "has-one", code: "QWERT" } }),
  );
  const signIn = async (): Promise<void> => {
    await page.getByRole("button", { name: "Sign in to play" }).click();
    await fill({ Email: EMAIL, Password: PASSWORD });
    await press("Sign in");
    await expect(box).toBeHidden();
    await expect(page.getByRole("button", { name: "Name: Ann" })).toBeVisible();
  };
  await page.getByRole("button", { name: "Sign in to play" }).click();
  await fill({ Email: EMAIL, Password: "not her password" });
  await press("Sign in");
  await expect(box.getByRole("alert")).toHaveText(/^Wrong email or password\./);
  await press("Close");

  await signIn();
  const create = page.getByRole("button", { name: "Create a match" });
  await create.click();
  await expect(
    page.getByText("You already have a match running. Its code is QWERT."),
  ).toBeVisible();

  status = 401;
  await create.click();
  await expect(page.getByText("Sign in again to keep playing.")).toBeVisible();
  await expect(create).toBeHidden();

  await signIn();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in to play" })).toBeVisible();
  await expect(page.locator("#stats")).toBeHidden();
  await expect.poll(() => cognito.asked).toContain("RevokeToken");
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in to play" })).toBeVisible();
});

test("you can get back in after forgetting your password", async ({ page }) => {
  const { cognito, player, box, fill, press } = await openMenu(page);
  player.name = "Ann";
  cognito.accounts.set(EMAIL, { password: "something else", status: "ready" });
  await page.getByRole("button", { name: "Sign in to play" }).click();
  await fill({ Email: EMAIL });
  await press("Forgot your password?");
  await press("Send code");
  await expect(box.getByRole("heading")).toHaveText("Choose a new password");
  await page.screenshot({ path: "test-results/password-reset.png" });
  await fill({ "Code from the email": CODE, Password: PASSWORD });
  await press("Save and sign in");
  await expect(page.getByRole("button", { name: "Name: Ann" })).toBeVisible();
});

test("you can finish an account that you started before, or were invited to", async ({ page }) => {
  const { cognito, player, box, fill, press } = await openMenu(page);
  player.name = "Ann";
  cognito.accounts.set(EMAIL, { password: PASSWORD, status: "unconfirmed" });
  await page.getByRole("button", { name: "Create an account" }).click();
  await fill({ Email: EMAIL, Password: PASSWORD });
  await press("Create account");
  await fill({ "Code from the email": CODE });
  await press("Confirm");
  await expect(page.getByRole("button", { name: "Name: Ann" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();

  // It is finished now, so there is nothing to start.
  await page.getByRole("button", { name: "Create an account" }).click();
  await fill({ Email: EMAIL, Password: PASSWORD });
  await press("Create account");
  await expect(box.getByRole("alert")).toHaveText(
    "That email already has an account. Sign in instead.",
  );

  cognito.accounts.set("bob@example.com", { password: "from the email", status: "invited" });
  await press("I already have an account");
  await fill({ Email: "bob@example.com", Password: "from the email" });
  await press("Sign in");
  await expect(box.getByRole("heading")).toHaveText("Choose a password");
  await fill({ Password: PASSWORD });
  await press("Save and sign in");
  await expect(box).toBeHidden();
  expect(cognito.accounts.get("bob@example.com")?.password).toBe(PASSWORD);
});

for (const [held, viewport] of [
  ["sideways", { width: 844, height: 390 }],
  ["upright", { width: 390, height: 844 }],
] as const) {
  test(`the box for accounts fits a phone held ${held}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const { box } = await openMenu(page);
    for (const name of ["Sign in to play", "Create an account"]) {
      await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: `test-results/signed-out-${held}.png` });
    await page.getByRole("button", { name: "Create an account" }).tap();
    await box.getByRole("button", { name: "Create account" }).scrollIntoViewIfNeeded();
    await expect(box.getByRole("button", { name: "Create account" })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/sign-up-${held}.png` });
  });
}
