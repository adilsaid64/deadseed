import { expect, type Page, test } from "@playwright/test";
import { type Debug, debug, playUntil } from "./players.ts";
import { walkTo } from "./walkTo.ts";

/** Where to stand to shoot one of your own doors without it opening for you. */
interface Spot {
  readonly door: string;
  readonly x: number;
  readonly y: number;
  readonly aim: number;
}

test("your base's doors open for you, and can be shot at and repaired", async ({ browser }) => {
  test.setTimeout(90_000);
  let spot: Spot | undefined;
  const hasSpot = async (page: Page): Promise<boolean> => {
    spot = await page.evaluate(findSpot);
    return spot !== undefined;
  };
  const player = await playUntil(browser, hasSpot, { hasTouch: true });
  if (!spot) throw new Error("There is nowhere to stand");
  const { page } = player;
  await expect(page.locator("#news")).toHaveText(/^Your base is the /);
  expect(Object.keys((await debug(page)).doors)).toHaveLength(2);
  await page.screenshot({ path: "test-results/base.png" });

  const { door: id, aim } = spot;
  const door = async () => {
    const known = (await debug(page)).doors[id];
    if (!known) throw new Error("You should always know about your own doors");
    return known;
  };
  await walkTo(page, spot);
  const [x, y] = [480 + Math.cos(aim) * 200, 300 + Math.sin(aim) * 200];
  await page.mouse.move(x, y);
  await page.waitForTimeout(500);
  expect((await door()).isOpen).toBe(false);
  await page.mouse.down();
  await expect.poll(async () => (await door()).health, { timeout: 20_000 }).toBeLessThan(96);
  await expect(page.locator("#news")).toHaveText("A door of your base is being damaged!");
  await expect(page.locator("#repair")).toHaveText(/^R Hold to repair the door \(9\d%\)$/);
  await page.screenshot({ path: "test-results/door-shot.png" });

  // Still holding the trigger, but busy.
  await page.keyboard.down("r");
  await page.waitForTimeout(150);
  const { shots } = await debug(page);
  const damaged = (await door()).health;
  await expect.poll(async () => (await door()).health).toBeGreaterThan(damaged);
  expect((await debug(page)).shots).toBe(shots);
  await page.keyboard.up("r");
  await expect.poll(async () => (await debug(page)).shots).toBeGreaterThan(shots);
  await expect.poll(async () => (await door()).health, { timeout: 20_000 }).toBeLessThan(96);
  await page.mouse.up();

  // The same again with a finger. The first tap brings up the buttons for it.
  await page.touchscreen.tap(480, 120);
  await expect(page.getByRole("button", { name: "Dash" })).toBeVisible();
  const button = await page.locator("#repair").boundingBox();
  if (!button) throw new Error("There is nothing to repair");
  const phone = await page.context().newCDPSession(page);
  const touchPoints = [{ x: button.x + 40, y: button.y + 15 }];
  await phone.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
  await expect.poll(async () => (await door()).health, { timeout: 15_000 }).toBe(100);
  await expect(page.locator("#repair")).toBeHidden();
  await phone.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  // Two tiles further is the middle of the doorway.
  await walkTo(page, { x: spot.x + Math.cos(aim) * 80, y: spot.y + Math.sin(aim) * 80 });
  expect((await door()).isOpen).toBe(true);
  await page.screenshot({ path: "test-results/door-open.png" });
  expect(player.errors).toEqual([]);
  await page.context().close();
});

/** Runs in the browser. Looks for a door with two bare tiles straight in front of it. */
function findSpot(): Spot | undefined {
  interface Area {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }
  interface Map {
    readonly size: number;
    readonly tiles: Record<number, number>;
    readonly doors: readonly Area[];
  }
  const { doors, home, map } = (window as unknown as { deadseed: Debug & { map: Map } }).deadseed;
  const FLOOR = 5;
  for (const door of Object.keys(doors)) {
    const area = map.doors[Number(door)];
    if (!area) continue;
    const isAcross = area.width > area.height;
    const isFirst = isAcross ? area.y === home.y : area.x === home.x;
    const [stepX, stepY] = isAcross ? [0, isFirst ? 1 : -1] : [isFirst ? 1 : -1, 0];
    const isBare = [1, 2].every(
      (step) => map.tiles[(area.y + stepY * step) * map.size + area.x + stepX * step] === FLOOR,
    );
    if (!isBare) continue;
    return {
      door,
      x: (area.x + stepX * 2) * 40 + 20,
      y: (area.y + stepY * 2) * 40 + 20,
      aim: Math.atan2(-stepY, -stepX),
    };
  }
  return undefined;
}
