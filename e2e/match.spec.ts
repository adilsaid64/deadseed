import { type Browser, expect, test } from "@playwright/test";
import {
  createMatch,
  type Debug,
  DISAGREEMENT,
  debug,
  openGame,
  type Player,
  waitForMatch,
} from "./players.ts";
import { keyWithRoom, walkToSquare } from "./walkTo.ts";

const LEFT_EDGE = { x: 20, y: 300 };
const SECOND_NAME = "Bob the 2nd";
const RIGHT_EDGE = { x: 940, y: 300 };

async function startTogether(browser: Browser): Promise<[Player, Player]> {
  const [first, second] = [await openGame(browser), await openGame(browser)];
  await first.page.goto("/");
  await first.page.getByRole("button", { name: "Create a match" }).click();
  await expect(first.page.locator("#waiting-code")).toHaveText(/^\w{5}$/);
  const code = await first.page.locator("#waiting-code").innerText();
  await second.page.goto("/");
  await second.page.getByRole("button", { name: "Choose a name" }).click();
  const nameBox = second.page.getByRole("textbox", { name: "What should other players call you?" });
  await nameBox.fill("<Bob>");
  await nameBox.press("Enter");
  await expect(second.page.getByText("Use 2 to 16 letters")).toBeVisible();
  await nameBox.fill(SECOND_NAME);
  await nameBox.press("Enter");
  await expect(second.page.getByRole("button", { name: `Name: ${SECOND_NAME}` })).toBeVisible();
  await second.page.getByLabel("Or join with a code").fill(code.toLowerCase());
  await second.page.getByRole("button", { name: "Join" }).click();

  // Friends start in the same squad, and can leave it and come back.
  const squads = first.page.locator("#squads section");
  const [firstSquad, secondSquad] = [squads.nth(0), squads.nth(1)];
  await expect(firstSquad).toContainText(SECOND_NAME);
  await second.page.getByRole("button", { name: "Join squad 2" }).click();
  await expect(secondSquad).toContainText(SECOND_NAME);
  await first.page.screenshot({ path: "test-results/waiting-room.png" });
  await second.page.getByRole("button", { name: "Join squad 1" }).click();
  await expect(firstSquad).toContainText(SECOND_NAME);
  // As enemies, so they start in different bases.
  await second.page.getByRole("button", { name: "Join squad 2" }).click();
  await expect(secondSquad).toContainText(SECOND_NAME);
  await expect(second.page.getByText("Waiting for Survivor to start")).toBeVisible();
  await expect(second.page.getByRole("button", { name: "Start" })).toBeHidden();

  await first.page.mouse.move(RIGHT_EDGE.x, RIGHT_EDGE.y);
  await first.page.getByRole("button", { name: "Start" }).press("Enter");
  await Promise.all([waitForMatch(first), waitForMatch(second)]);
  await expect(second.page.locator("#shown-code")).toHaveText(code);
  await expect(first.page.locator("#player-count")).toHaveText("2 players here");
  return [first, second];
}

// Games left open keep drawing, and slow down every test after them.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("two players share a world, and only see each other when they should", async ({ browser }) => {
  test.setTimeout(120_000);
  const [first, second] = await startTogether(browser);
  const { id } = await debug(second.page);
  // Everyone knows who is in the match, but being in sight is what gets someone sent again.
  const sentBefore = first.received.length;
  const mentions = (): boolean =>
    first.received.slice(sentBefore).some((bytes) => bytes.includes(id));

  // Behind the walls of their own base. Moving about must not give them away.
  await second.page.keyboard.down("KeyW");
  await second.page.waitForTimeout(400);
  await second.page.keyboard.up("KeyW");
  await second.page.waitForTimeout(400);
  expect(first.received.length - sentBefore).toBeGreaterThan(5);
  expect((await debug(first.page)).visible).toHaveLength(0);
  expect(mentions()).toBe(false);
  await first.page.screenshot({ path: "test-results/hidden.png" });

  // Meeting in the open brings them into view. If zombies get whoever is there first, they try again.
  await expect(async () => {
    await Promise.all([walkToSquare(first.page, 60), walkToSquare(second.page, -60)]);
    await first.page.mouse.move(LEFT_EDGE.x, LEFT_EDGE.y);
    await expect
      .poll(async () => (await debug(first.page)).visible.length, { timeout: 3000 })
      .toBe(1);
  }).toPass({ timeout: 90_000 });
  expect(mentions()).toBe(true);
  await first.page.waitForTimeout(400);
  const [seen] = (await debug(first.page)).visible;
  const actual = (await debug(second.page)).self;
  expect(seen?.name).toBe(SECOND_NAME);
  expect(seen?.coat).toBe(actual.coat);
  expect(actual.coat).not.toBe((await debug(first.page)).self.coat);
  expect(Math.hypot((seen?.x ?? 0) - actual.x, (seen?.y ?? 0) - actual.y)).toBeLessThan(2);
  await first.page.screenshot({ path: "test-results/seen.png" });
  await second.page.screenshot({ path: "test-results/second.png" });

  // Zombies may have got one of them on the way.
  const errors = [...first.errors, ...second.errors];
  expect(errors.filter((line) => !line.includes(DISAGREEMENT))).toEqual([]);
});

test("moving feels instant with 100 ms of delay, and the server agrees", async ({ browser }) => {
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
  await page.waitForTimeout(1000);

  const reactedInMs = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const game = window as unknown as { deadseed: Debug };
        const startX = game.deadseed.self.x;
        const startedAt = performance.now();
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA" }));
        const check = (): void => {
          if (Math.abs(game.deadseed.self.x - startX) > 0.5) resolve(performance.now() - startedAt);
          else requestAnimationFrame(check);
        };
        check();
      }),
  );
  await page.waitForTimeout(700);
  await page.keyboard.press("Space");
  await page.waitForTimeout(700);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA" })));
  await page.waitForTimeout(500);
  const { drift, fps } = await debug(page);
  console.log({ reactedInMs, drift, fps });
  expect(reactedInMs).toBeLessThan(90);
  expect(drift).toBeLessThan(1);
  expect(player.errors).toEqual([]);
});

test("a slow computer turns you just as fast", async ({ browser }) => {
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
  await page.mouse.move(RIGHT_EDGE.x, RIGHT_EDGE.y);
  await expect.poll(async () => Math.abs((await debug(page)).self.aim)).toBeLessThan(0.3);

  const framesToTurn = await page.evaluate(
    (x) =>
      new Promise<number>((resolve) => {
        const game = window as unknown as { deadseed: Debug };
        window.dispatchEvent(
          new PointerEvent("pointermove", { clientX: x, clientY: window.innerHeight / 2 }),
        );
        let frames = 0;
        const slowFrame = (): void => {
          if (Math.abs(game.deadseed.self.aim) > 2.5) {
            resolve(frames);
            return;
          }
          frames++;
          const until = performance.now() + 100;
          while (performance.now() < until);
          requestAnimationFrame(slowFrame);
        };
        slowFrame();
      }),
    LEFT_EDGE.x,
  );
  // Half a turn takes a quarter of a second, which is about three of these frames.
  expect(framesToTurn).toBeLessThan(7);
});

test("a dropped connection comes back by itself, and you can still move", async ({ browser }) => {
  const player = await openGame(browser);
  const { page } = player;
  let drop = (): void => {};
  await page.routeWebSocket(/sessionId/, (socket) => {
    const server = socket.connectToServer();
    drop = () => {
      void server.close({ code: 4010 });
      void socket.close({ code: 4010 });
    };
  });
  await createMatch(player);
  // Colyseus only reconnects if the connection had lasted 5 seconds.
  await page.waitForTimeout(5500);
  const before = await debug(page);
  drop();
  await expect(page.locator("#connection")).toHaveText("Connection lost. Reconnecting…");
  await expect(page.locator("#connection")).toHaveText("", { timeout: 10_000 });
  await page.waitForTimeout(500);
  const after = await debug(page);
  expect(after.id).toBe(before.id);
  expect(Math.hypot(after.self.x - before.self.x, after.self.y - before.self.y)).toBeLessThan(5);

  const key = await keyWithRoom(page);
  await page.keyboard.down(key);
  const moved = async (): Promise<number> => {
    const { self } = await debug(page);
    return Math.hypot(self.x - after.self.x, self.y - after.self.y);
  };
  await expect.poll(moved).toBeGreaterThan(20);
  await page.keyboard.up(key);
});

test("refreshing the page brings you back as the same player, and your stats add up", async ({
  browser,
}) => {
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
  await expect(page.locator("#stats")).toBeHidden();
  await page.keyboard.down("KeyS");
  await page.waitForTimeout(1500);
  await page.keyboard.up("KeyS");
  await page.waitForTimeout(500);
  const before = await debug(page);

  await page.reload();
  await expect(page.locator("#stat-matches")).toHaveText("1");
  await expect(page.locator("#stat-alive")).toHaveText(/^[1-9]\d*s$/);
  await page.getByRole("button", { name: "Join" }).click();
  await waitForMatch(player);
  const after = await debug(page);
  expect(after.id).toBe(before.id);
  expect(after.self.coat).toBe(before.self.coat);
  expect(Math.hypot(after.self.x - before.self.x, after.self.y - before.self.y)).toBeLessThan(5);
  expect(player.errors).toEqual([]);
});

test("you can join a match that has already started, or leave before it does", async ({
  browser,
}) => {
  const [first, late] = [await openGame(browser), await openGame(browser)];
  await createMatch(first);
  const code = await first.page.locator("#shown-code").innerText();
  await late.page.goto(`/#${code}`);
  await late.page.getByRole("button", { name: "Join" }).click();
  await waitForMatch(late);
  await expect(late.page.locator("#waiting-room")).toBeHidden();
  await expect(late.page.locator("#player-count")).toHaveText("2 players here");

  const leaver = await openGame(browser);
  await leaver.page.goto("/");
  await leaver.page.getByRole("button", { name: "Create a match" }).click();
  await leaver.page.getByRole("button", { name: "Leave" }).click();
  await expect(leaver.page.getByText("You left the match, or it ended.")).toBeVisible();
  await expect(leaver.page.locator("#stats")).toBeHidden();
  expect([...first.errors, ...late.errors, ...leaver.errors]).toEqual([]);
});

test("a waiting room keeps AWS awake, and doesn't need the first host to start", async ({
  browser,
}) => {
  const [first, second] = [await openGame(browser), await openGame(browser)];
  await first.page.goto("/");
  await first.page.getByRole("button", { name: "Create a match" }).click();
  await expect(first.page.locator("#waiting-code")).toHaveText(/^\w{5}$/);
  const code = await first.page.locator("#waiting-code").innerText();

  const { page } = second;
  const sent: string[] = [];
  page.on("websocket", (socket) =>
    socket.on("framesent", ({ payload }) => sent.push(payload.toString())),
  );
  await page.clock.install();
  await page.goto(`/#${code}`);
  await page.getByRole("button", { name: "Join" }).click();
  await expect(page.getByText("Waiting for Survivor to start")).toBeVisible();
  await page.clock.fastForward(60_000);
  await expect.poll(() => sent.some((message) => message.includes("keep-awake"))).toBe(true);

  await first.page.close();
  await page.getByRole("button", { name: "Start" }).click();
  await waitForMatch(second);
  expect(second.errors).toEqual([]);
});

test("on a computer you can zoom without shooting, and it is remembered", async ({ browser }) => {
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
  const { zoom } = await debug(page);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.keyboard.press("Equal");
  await expect.poll(async () => (await debug(page)).zoom / zoom).toBeCloseTo(1.5);
  // The space bar is still for dashing.
  await page.keyboard.press("Space");
  await expect.poll(async () => (await debug(page)).dashCooldownTicks).toBeGreaterThan(0);
  const { shots, zoom: closer } = await debug(page);
  expect(shots).toBe(0);
  expect(closer / zoom).toBeCloseTo(1.5);

  await page.reload();
  await page.getByRole("button", { name: "Join" }).click();
  await waitForMatch(player);
  await expect.poll(async () => (await debug(page)).zoom / zoom).toBeCloseTo(1.5);
  // As far out as it goes.
  for (let press = 0; press < 6; press++) await page.keyboard.press("Minus");
  await expect.poll(async () => (await debug(page)).zoom / zoom).toBeCloseTo(0.8);
  expect(player.errors).toEqual([]);
});

test("a made-up code gets a clear answer", async ({ page }) => {
  await page.goto("/#ZZZZZ");
  await page.getByRole("button", { name: "Join" }).click();
  await expect(page.locator("#message")).toContainText("No match has that code");
});

test("a match that can't be reached at first is tried again", async ({ browser }) => {
  const player = await openGame(browser);
  const { page } = player;
  await page.addInitScript(() => {
    const Native = window.WebSocket;
    const game = window as unknown as { failedTries: number };
    game.failedTries = 0;
    window.WebSocket = class extends Native {
      constructor(url: string | URL, protocols?: string | string[]) {
        const fails = String(url).includes("sessionId") && game.failedTries < 3;
        if (fails) game.failedTries++;
        super(fails ? "ws://localhost:1" : url, protocols);
      }
    };
  });
  await createMatch(player);
  await expect(page.locator("#player-count")).toHaveText("Just you so far");
  expect(
    await page.evaluate(() => (window as unknown as { failedTries: number }).failedTries),
  ).toBe(3);
});

test("a match that refuses you, or goes quiet, says so instead of hanging", async ({ browser }) => {
  const refused = (await openGame(browser)).page;
  await refused.routeWebSocket(/sessionId/, (socket) => socket.close({ code: 4003 }));
  const quiet = (await openGame(browser)).page;
  await quiet.routeWebSocket(/sessionId/, (socket) => {
    let heard = 0;
    socket.connectToServer().onMessage((message) => {
      if (heard++ === 0) socket.send(message);
    });
  });
  for (const [page, longestMs] of [
    [refused, 4000],
    [quiet, 10_000],
  ] as const) {
    await page.goto("/");
    await page.getByRole("button", { name: "Create a match" }).click();
    const message = page.locator("#message");
    await expect(message).toHaveText("Couldn't join that match. Try again.", {
      timeout: longestMs,
    });
  }
});

test("zombies find you, and holding the trigger kills them", async ({ browser }) => {
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
  await expect(page.locator("#health")).toHaveText("100");
  await walkToSquare(page);

  // Looks all round until one is in view, then keeps the mouse on it.
  await page.evaluate(() => {
    const game = window as unknown as { deadseed: Debug };
    const lookAround = (): void => {
      const { self, zombies } = game.deadseed;
      const target = zombies.find(({ isDead }) => !isDead);
      const aim = target
        ? Math.atan2(target.y - self.y, target.x - self.x)
        : performance.now() / 700;
      const clientX = window.innerWidth / 2 + Math.cos(aim) * 220;
      const clientY = window.innerHeight / 2 + Math.sin(aim) * 220;
      window.dispatchEvent(new PointerEvent("pointermove", { clientX, clientY }));
      requestAnimationFrame(lookAround);
    };
    lookAround();
  });
  const living = async (): Promise<number> =>
    (await debug(page)).zombies.filter(({ isDead }) => !isDead).length;
  const hasBledToDeath = async (): Promise<boolean> => {
    const { zombies, bloodDrops } = await debug(page);
    return bloodDrops > 0 && zombies.some(({ isDead }) => isDead);
  };
  await expect.poll(living, { timeout: 25_000 }).toBeGreaterThan(0);
  await page.screenshot({ path: "test-results/zombie.png" });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { button: 0 })));
  await expect.poll(hasBledToDeath, { timeout: 10_000, intervals: [50] }).toBe(true);
  await page.screenshot({ path: "test-results/shot.png" });
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup", { button: 0 })));

  const { shots, drift } = await debug(page);
  console.log({ shots, drift });
  expect(shots).toBeGreaterThanOrEqual(3);
  expect(player.errors).toEqual([]);
});

test("bites draw blood, and the screen shows when you are nearly dead", async ({ browser }) => {
  test.setTimeout(90_000);
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
  const [screenBlood, lowHealth] = [page.locator("#screen-blood"), page.locator("#low-health")];
  await expect(screenBlood).toHaveCSS("opacity", "0");
  await page.setViewportSize({ width: 1100, height: 640 });
  await expect(screenBlood).toHaveJSProperty("width", 1100);
  await expect(screenBlood).toHaveJSProperty("height", 640);
  await walkToSquare(page);

  // Standing still, until the zombies come.
  const bloodDrops = async (): Promise<number> => (await debug(page)).bloodDrops;
  await expect.poll(bloodDrops, { timeout: 45_000, intervals: [50] }).toBeGreaterThan(0);
  await expect(lowHealth).toHaveClass("beating", { timeout: 30_000 });
  await expect(screenBlood).not.toHaveCSS("opacity", "0");
  await page.screenshot({ path: "test-results/nearly-dead.png" });

  await expect(page.locator("#died")).toBeVisible({ timeout: 30_000 });
  expect(player.errors).toEqual([]);
  await expect(page.locator("#died")).toBeHidden({ timeout: 10_000 });
  await expect(lowHealth).not.toHaveClass("beating");
  await expect(screenBlood).toHaveCSS("opacity", "0");
  // No browser can know where the server will bring it back.
  expect(player.errors.filter((line) => !line.includes(DISAGREEMENT))).toEqual([]);
});
