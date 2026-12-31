import { expect, type Page } from "@playwright/test";
import { aimAtZombies, holdTrigger } from "./fight.ts";
import { createMatch, type Debug, DISAGREEMENT, debug, openGame, playUntil } from "./players.ts";
import { test } from "./test.ts";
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
  await expect(page.getByText("Capture", { exact: true })).toBeVisible();
  await expect(page.getByText("Protect")).toBeHidden();
  expect(Object.keys((await debug(page)).doors)).toHaveLength(2);
  await expect(page.locator("#clock")).toHaveText(/^9:\d\d$/);
  await expect(page.locator("#scores")).toHaveText(/^\s*You\s*0\s*$/);
  await expect(page.getByLabel("1 base")).toBeVisible();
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
  await expect(page.getByText("Protect", { exact: true })).toBeVisible();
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
});

test("a base that nobody holds is full of zombies, and yours once they are dead", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const player = await openGame(browser);
  await createMatch(player);
  const { page, errors } = player;
  const held = async (): Promise<number> => {
    const { bases, squad } = await debug(page);
    return bases.filter(({ holder }) => holder === squad).length;
  };
  expect(await held()).toBe(1);
  const base = await page.evaluate(findSpareBase);
  const zombiesLeft = async (): Promise<number> =>
    (await debug(page)).bases.find(({ building }) => building === base.building)?.zombies ?? 0;
  const atFirst = await zombiesLeft();
  expect(atFirst).toBeGreaterThan(0);

  // They may well die in there, but the zombies that they kill stay dead.
  await aimAtZombies(page);
  await holdTrigger(page);
  await expect(async () => {
    await walkTo(page, base);
    await expect(page.locator("#capture")).toHaveText(/^\s*\d+ zombies? left in the /);
    await expect(page.locator("#capture-track")).toBeHidden();
  }).toPass({ timeout: 60_000 });
  await page.screenshot({ path: "test-results/nest.png" });
  await expect(async () => {
    await walkTo(page, base);
    await expect.poll(zombiesLeft, { timeout: 20_000 }).toBe(0);
    await expect(page.locator("#capture")).toHaveText(/You are taking the /);
    await page.screenshot({ path: "test-results/capturing.png" });
    await expect.poll(held, { timeout: 15_000 }).toBe(2);
  }).toPass({ timeout: 150_000 });
  await expect(page.locator("#news")).toHaveText(/^You captured the .+!$/);
  await expect(page.locator("#capture")).toBeHidden();
  await expect(page.getByLabel("2 bases")).toBeVisible();
  await expect.poll(async () => (await debug(page)).points[0]).toBeGreaterThan(1);
  await page.screenshot({ path: "test-results/captured.png" });
  expect(errors.filter((line) => !line.includes(DISAGREEMENT))).toEqual([]);
});

test("you are told how it ends for your bases, but not for anyone else's", async ({ page }) => {
  await page.goto("/");
  const news = await page.evaluate(async () => {
    const [NOBODY, YOU, THEM, HOSPITAL] = [-1, 0, 1, 0];
    const file = "/src/match/BaseNews.ts";
    const { BaseNews } = await import(file);
    const base = { building: 0, holder: YOU };
    const own = { wavesBeaten: 0 };
    const map = { buildings: [{ kind: HOSPITAL }] };
    const shown = new BaseNews({ map, squad: YOU, squads: [own], bases: [base] });
    const after = (elapsedMs: number): string => {
      shown.update(elapsedMs);
      const line = document.querySelector<HTMLElement>("#news");
      return line?.hidden ? "" : (line?.textContent ?? "");
    };
    const heldBy = (holder: number): string => {
      base.holder = holder;
      return after(0);
    };
    own.wavesBeaten++;
    const heard = [after(0), heldBy(NOBODY), heldBy(YOU), heldBy(THEM)];
    return [...heard, after(5000), heldBy(NOBODY)];
  });
  expect(news).toEqual([
    "You beat the wave! Bonus points.",
    "You lost the hospital to the horde!",
    "You captured the hospital!",
    "You lost the hospital to squad 2!",
    "",
    "",
  ]);
});

/** Runs in the browser. The nearest bare floor in a base that nobody holds. */
function findSpareBase(): { building: number; x: number; y: number } {
  interface Map {
    readonly size: number;
    readonly tiles: Record<number, number>;
    readonly buildings: readonly { x: number; y: number; width: number; height: number }[];
  }
  const { bases, map, self } = (window as unknown as { deadseed: Debug & { map: Map } }).deadseed;
  const FLOOR = 5;
  const floor = bases.flatMap(({ building, holder }) => {
    const area = map.buildings[building];
    if (holder !== -1 || !area) return [];
    return Array.from({ length: area.width * area.height }, (_, index) => ({
      building,
      x: area.x + (index % area.width),
      y: area.y + Math.floor(index / area.width),
    })).filter(({ x, y }) => map.tiles[y * map.size + x] === FLOOR);
  });
  const [nearest] = floor
    .map(({ building, x, y }) => ({ building, x: (x + 0.5) * 40, y: (y + 0.5) * 40 }))
    .sort(
      (a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y),
    );
  if (!nearest) throw new Error("Somebody holds every base");
  return nearest;
}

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
