import { type BrowserContext, expect } from "@playwright/test";
import { SIGN_IN_PAGE, SIGN_IN_PORT } from "../playwright.config.ts";
import { test } from "./test.ts";

const CLIENT = "the-game";

/** Stands in for Cognito, whose page is a link here instead of a password box. */
async function pretendToBeCognito(context: BrowserContext): Promise<void> {
  let nonce: string | null = null;
  await context.route(`${SIGN_IN_PAGE}/**`, async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    const headers = { "access-control-allow-origin": "*" };
    if (pathname === "/.well-known/openid-configuration") {
      const json = {
        issuer: SIGN_IN_PAGE,
        authorization_endpoint: `${SIGN_IN_PAGE}/authorize`,
        token_endpoint: `${SIGN_IN_PAGE}/token`,
      };
      return route.fulfill({ headers, json });
    }
    if (pathname === "/authorize") {
      expect(searchParams.get("code_challenge_method")).toBe("S256");
      nonce = searchParams.get("nonce");
      const back = new URL(String(searchParams.get("redirect_uri")));
      back.search = String(
        new URLSearchParams({ code: "one-off", state: String(searchParams.get("state")) }),
      );
      const body = `<a href="${back.href.replaceAll("&", "&amp;")}">Continue</a>`;
      return route.fulfill({ contentType: "text/html", body });
    }
    if (pathname === "/token") {
      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: SIGN_IN_PAGE,
        aud: CLIENT,
        sub: "ann",
        iat: now,
        exp: now + 3600,
        nonce,
      };
      const encode = (part: object): string =>
        Buffer.from(JSON.stringify(part)).toString("base64url");
      const json = {
        access_token: "anns-pass",
        id_token: `${encode({ alg: "none" })}.${encode(claims)}.`,
        token_type: "Bearer",
        expires_in: 3600,
      };
      return route.fulfill({ headers, json });
    }
    return route.fulfill({ contentType: "text/html", body: "Signed out" });
  });
}

test("on AWS you sign in first, and still have the code you were sent", async ({ page }) => {
  await pretendToBeCognito(page.context());
  const passes: (string | undefined)[] = [];
  let status = 200;
  await page.route("**/api/lobbies", (route) => {
    passes.push(route.request().headers().authorization);
    return route.fulfill({ status, json: { status: "has-one", code: "QWERT" } });
  });

  let name: string | undefined;
  await page.route("**/api/player", (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer anns-pass");
    if (request.method() === "PUT") {
      name = (request.postDataJSON() as { name: string }).name;
      return route.fulfill({ json: { status: "saved", name } });
    }
    const stats = { matches: 4, kills: 52, deaths: 9, secondsAlive: 4210, bestScore: 310 };
    return route.fulfill({ json: { name, stats } });
  });

  const home = `http://localhost:${SIGN_IN_PORT}/`;
  await page.goto(`${home}#ABCDE`);
  const create = page.getByRole("button", { name: "Create a match" });
  await expect(page.getByRole("button", { name: "Sign in to play" })).toBeVisible();
  await expect(create).toBeHidden();
  await expect(page.getByLabel("Or join with a code")).toBeHidden();

  await page.getByRole("button", { name: "Sign in to play" }).click();
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page.getByLabel("Or join with a code")).toHaveValue("ABCDE");
  await expect(page).toHaveURL(`${home}#ABCDE`);
  await expect(page.locator("#stats")).toContainText("52");
  await expect(page.locator("#stat-alive")).toHaveText("1h 10m");

  // Newcomers are asked for a name, once.
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("Ann");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Name: Ann" })).toBeVisible();

  await create.click();
  await expect(
    page.getByText("You already have a match running. Its code is QWERT."),
  ).toBeVisible();
  expect(passes).toEqual(["Bearer anns-pass"]);

  status = 401;
  await create.click();
  await expect(page.getByText("Sign in again to keep playing.")).toBeVisible();
  await expect(create).toBeHidden();

  await page.getByRole("button", { name: "Sign in to play" }).click();
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Name: Ann" })).toBeVisible();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("Signed out")).toBeVisible();
  await page.goto(home);
  await expect(page.getByRole("button", { name: "Sign in to play" })).toBeVisible();
});
