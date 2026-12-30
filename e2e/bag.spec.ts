import { expect, type Page, test } from "@playwright/test";
import { createMatch, DISAGREEMENT, debug, openGame } from "./players.ts";
import { walkTo } from "./walkTo.ts";

/** Written out, because these tests only know what a player would. */
const [NOTHING, PISTOL, SHOTGUN, RIFLE, AMMO] = [0, 1, 2, 3, 5];
const ARMOURY = 1;

const box = (page: Page, place: number) => page.locator("#bag button").nth(place - 1);

test("what you drop lies on the ground until you take it again", async ({ browser }) => {
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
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
  await expect(page.locator("#pick-up")).toBeHidden();

  // The wheel goes round to the other end.
  for (let turn = 0; turn < 3; turn++) await page.mouse.wheel(0, 100);
  await expect(box(page, 1)).toHaveAttribute("aria-pressed", "true");
  expect(player.errors).toEqual([]);
  await page.context().close();
});

test("you can walk to the armoury, arm yourself and use up ammo", async ({ browser }) => {
  test.setTimeout(90_000);
  const player = await openGame(browser);
  const { page } = player;
  await createMatch(player);
  const floor = await floorOf(page, ARMOURY);

  const isArmed = async (): Promise<boolean> => {
    const { bag } = await debug(page);
    return bag.includes(AMMO) && (bag.includes(SHOTGUN) || bag.includes(RIFLE));
  };
  // Looks in each part of the building, and takes whatever is there.
  for (let stop = 0; stop < floor.length && !(await isArmed()); stop += 4) {
    const place = floor[stop];
    if (place) await walkTo(page, place);
    for (const x of [100, 860]) {
      await page.mouse.move(x, 300);
      await page.waitForTimeout(250);
      const { bag, items } = await debug(page);
      const wanted = items.find(({ item }) => item === AMMO || !bag.includes(item));
      if (!wanted) continue;
      await walkTo(page, wanted);
      await page.keyboard.press("e");
      await page.waitForTimeout(300);
    }
  }
  const { bag, ammo } = await debug(page);
  expect(ammo).toBeGreaterThan(0);
  const gun = bag.findIndex((item) => item === SHOTGUN || item === RIFLE);
  await page.keyboard.press(String(gun + 1));
  await page.mouse.down();
  await expect.poll(async () => (await debug(page)).ammo).toBeLessThan(ammo);
  await page.mouse.up();
  await page.screenshot({ path: "test-results/armed.png" });
  expect(bag).toContain(PISTOL);
  // They may have died on the way, and no browser can know where the server will bring it back.
  expect(player.errors.filter((line) => !line.includes(DISAGREEMENT))).toEqual([]);
  await page.context().close();
});

test("on a phone you tap to choose or take, and hold to drop", async ({ browser }) => {
  const viewport = { width: 390, height: 844 };
  const player = await openGame(browser, { viewport, isMobile: true, hasTouch: true });
  const { page } = player;
  await createMatch(player);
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

/** The middle of every bare bit of floor in the first building of a kind. */
function floorOf(page: Page, kind: number): Promise<{ x: number; y: number }[]> {
  return page.evaluate((wanted) => {
    const { map } = (window as unknown as { deadseed: { map: Map } }).deadseed;
    interface Map {
      readonly size: number;
      readonly tiles: Record<number, number>;
      readonly buildings: { kind: number; x: number; y: number; width: number; height: number }[];
    }
    const building = map.buildings.find((each) => each.kind === wanted);
    if (!building) return [];
    const floor = [];
    for (let y = building.y; y < building.y + building.height; y++) {
      for (let x = building.x; x < building.x + building.width; x++) {
        if (map.tiles[y * map.size + x] === 5) floor.push({ x: x * 40 + 20, y: y * 40 + 20 });
      }
    }
    return floor;
  }, kind);
}
