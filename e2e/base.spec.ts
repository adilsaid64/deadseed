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
  await expect(page.locator("#news")).toHaveText(/^A door of your .+ is being damaged!$/);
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
  await expect(page.locator("#news")).toHaveText(/^You have the .+!/);
  await expect(page.locator("#capture")).toBeHidden();
  await expect(page.getByLabel("2 bases")).toBeVisible();
  await expect.poll(async () => (await debug(page)).points[0]).toBeGreaterThan(1);
  await page.screenshot({ path: "test-results/captured.png" });
  expect(errors.filter((line) => !line.includes(DISAGREEMENT))).toEqual([]);
});

test("you are warned about waves, and told how they end", async ({ page }) => {
  await page.goto("/");
  /** What the news says after each change to who holds a hospital, and what zombies are doing. */
  const news = await page.evaluate(async () => {
    const [NOBODY, HORDE, HOSPITAL] = [-1, -2, 0];
    const file = "/src/match/BaseNews.ts";
    const { BaseNews } = await import(file);
    const base = { building: 0, holder: 0, taker: NOBODY, taken: 0 };
    const wave = { building: NOBODY, secondsLeft: 0 };
    const own = { wavesBeaten: 0 };
    const squads = [own, { wavesBeaten: 0 }];
    const map = { buildings: [{ kind: HOSPITAL, x: 0, y: 0, width: 9, height: 9 }], doors: [] };
    const watch = (squad: number) => {
      const shown = new BaseNews({ map, squad, squads, bases: [base], wave, doors: new Map() });
      return (change: Partial<typeof base>, next: typeof wave): string => {
        Object.assign(base, change);
        Object.assign(wave, next);
        shown.update(0);
        return `${document.querySelector("#news")?.textContent} ${shown.alarms.length}`;
      };
    };
    const yours = watch(0);
    const beatIt = (): string => {
      own.wavesBeaten++;
      return yours({}, { building: NOBODY, secondsLeft: 0 });
    };
    const heard = [
      yours({}, { building: 0, secondsLeft: 20 }),
      yours({}, { building: 0, secondsLeft: 1 }),
      yours({}, { building: 0, secondsLeft: 0 }),
      beatIt(),
      yours({}, { building: 0, secondsLeft: 0 }),
      yours({ taker: HORDE, taken: 5 }, { building: 0, secondsLeft: 0 }),
      yours({ holder: NOBODY, taker: NOBODY, taken: 0 }, { building: NOBODY, secondsLeft: 0 }),
    ];
    base.holder = 1;
    return [...heard, watch(0)({}, { building: 0, secondsLeft: 20 })];
  });
  expect(news).toEqual([
    "Zombies are coming in 20 seconds to take your hospital! 1",
    "Zombies are coming in 1 second to take your hospital! 1",
    "Zombies are on the way to take your hospital! 1",
    "You beat the wave! Bonus points. 0",
    "Zombies are on the way to take your hospital! 1",
    "The horde is taking your hospital! 1",
    "You lost the hospital to the horde! 0",
    "Zombies are coming for Squad 2's hospital. 0",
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
