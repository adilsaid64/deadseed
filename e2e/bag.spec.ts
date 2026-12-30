import { expect, type Page, test } from "@playwright/test";
import { type Debug, DISAGREEMENT, debug, playUntil } from "./players.ts";
import { walkTo } from "./walkTo.ts";

/** Written out, because these tests only know what a player would. */
const [NOTHING, PISTOL, SHOTGUN, RIFLE, SUBMACHINE_GUN] = [0, 1, 2, 3, 4];
const AMMO = [6, 7, 8];
const [LIGHT_ROUNDS, HEAVY_ROUNDS, SHELLS] = AMMO as [number, number, number];
const AMMO_FOR: Record<number, number> = {
  [SHOTGUN]: SHELLS,
  [RIFLE]: HEAVY_ROUNDS,
  [SUBMACHINE_GUN]: LIGHT_ROUNDS,
};
/** The only base without a gun in it. */
const HOSPITAL = 0;

/** Bases have things lying about, and you are only offered the nearest. */
const hasNothingInReach = (page: Page): Promise<boolean> => page.locator("#pick-up").isHidden();

const box = (page: Page, place: number) => page.locator("#bag button").nth(place - 1);

test("what you drop lies on the ground until you take it again", async ({ browser }) => {
  const player = await playUntil(browser, hasNothingInReach);
  const { page } = player;
  await expect(box(page, 1)).toHaveAccessibleName("1: Pistol");
  await expect(box(page, 1)).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("g");
  await expect(box(page, 1)).toHaveAccessibleName("1: Empty");
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
  expect((await debug(page)).shots).toBe(0);

  await page.keyboard.press("3");
  await expect(box(page, 3)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#pick-up")).toHaveText("E Take pistol");
  await page.keyboard.press("e");
  await expect(box(page, 3)).toHaveAccessibleName("3: Pistol");
  await expect(page.getByRole("button", { name: "Take pistol" })).toBeHidden();

  // The wheel goes round to the other end.
  for (let turn = 0; turn < 3; turn++) await page.mouse.wheel(0, 100);
  await expect(box(page, 1)).toHaveAttribute("aria-pressed", "true");
  expect(player.errors).toEqual([]);
  await page.context().close();
});

test("you can arm yourself in your base and use up ammo", async ({ browser }) => {
  test.setTimeout(90_000);
  const player = await playUntil(
    browser,
    async (page) => (await debug(page)).home.kind !== HOSPITAL,
  );
  const { page } = player;
  const floor = await floorOfHome(page);

  /** The first gun they have something to fire from. */
  const loadedGun = async (): Promise<number | undefined> => {
    const { bag, ammo } = await debug(page);
    return bag.find((item) => (ammo[AMMO_FOR[item] ?? NOTHING] ?? 0) > 0);
  };
  // Looks in each part of the building, and takes whatever is there.
  for (let stop = 0; stop < floor.length && !(await loadedGun()); stop += 4) {
    const place = floor[stop];
    if (place) await walkTo(page, place);
    for (const x of [100, 860]) {
      await page.mouse.move(x, 300);
      await page.waitForTimeout(250);
      const { bag, items } = await debug(page);
      const wanted = items.find(({ item }) => !bag.includes(item));
      if (!wanted) continue;
      await walkTo(page, wanted);
      // Ammo needs no asking.
      if (!AMMO.includes(wanted.item)) await page.keyboard.press("e");
      await page.waitForTimeout(300);
    }
  }
  const gun = await loadedGun();
  if (!gun) throw new Error("There was nothing to fire");
  const { bag, ammo } = await debug(page);
  expect(bag.filter((item) => AMMO.includes(item))).toEqual([]);
  const used = AMMO_FOR[gun] ?? NOTHING;
  const left = async (): Promise<number> => (await debug(page)).ammo[used] ?? 0;
  await page.keyboard.press(String(bag.indexOf(gun) + 1));
  await expect(page.locator("#ammo .in-use")).toHaveText(String(ammo[used]));
  await page.mouse.down();
  await expect.poll(left).toBeLessThan(ammo[used] ?? 0);
  await page.mouse.up();
  await page.screenshot({ path: "test-results/armed.png" });
  expect(bag).toContain(PISTOL);
  // They may have died on the way, and no browser can know where the server will bring it back.
  expect(player.errors.filter((line) => !line.includes(DISAGREEMENT))).toEqual([]);
  await page.context().close();
});

test("on a phone you tap to choose or take, and hold to drop", async ({ browser }) => {
  const viewport = { width: 390, height: 844 };
  const phoneLike = { viewport, isMobile: true, hasTouch: true };
  const player = await playUntil(browser, hasNothingInReach, phoneLike);
  const { page } = player;
  for (const place of [1, 5]) await expect(box(page, place)).toBeInViewport({ ratio: 1 });
  await box(page, 4).tap();
  await expect(box(page, 4)).toHaveAttribute("aria-pressed", "true");
  expect((await debug(page)).holding).toBe(NOTHING);

  const first = await box(page, 1).boundingBox();
  if (!first) throw new Error("There is no bag");
  const touchPoints = [{ x: first.x + 20, y: first.y + 20 }];
  const phone = await page.context().newCDPSession(page);
  await phone.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
  await tapWithAnotherFinger(page);
  await expect(box(page, 1)).toHaveAccessibleName("1: Empty");
  await phone.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  await page.getByRole("button", { name: "Take pistol" }).tap();
  await expect(box(page, 1)).toHaveAccessibleName("1: Pistol");
  expect((await debug(page)).holding).toBe(PISTOL);
  expect(player.errors).toEqual([]);
  await page.context().close();
});

/** Written out, because Chrome can't pretend to lift one finger while another stays down. */
function tapWithAnotherFinger(page: Page): Promise<void> {
  return page.evaluate(() => {
    const finger = {
      pointerId: 99,
      pointerType: "touch",
      clientX: 80,
      clientY: 400,
      bubbles: true,
    };
    for (const type of ["pointerdown", "pointerup"]) {
      document.body.dispatchEvent(new PointerEvent(type, finger));
    }
  });
}

/** The middle of every bare bit of floor in your base. */
function floorOfHome(page: Page): Promise<{ x: number; y: number }[]> {
  return page.evaluate(() => {
    const { home, map } = (window as unknown as { deadseed: Debug & { map: Map } }).deadseed;
    interface Map {
      readonly size: number;
      readonly tiles: Record<number, number>;
    }
    const floor = [];
    for (let y = home.y; y < home.y + home.height; y++) {
      for (let x = home.x; x < home.x + home.width; x++) {
        if (map.tiles[y * map.size + x] === 5) floor.push({ x: x * 40 + 20, y: y * 40 + 20 });
      }
    }
    return floor;
  });
}
