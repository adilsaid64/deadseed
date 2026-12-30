import type { Page } from "@playwright/test";
import type { Debug } from "./players.ts";

/** From now on, keeps the mouse on the nearest zombie in view, or looks all round for one. */
export async function aimAtZombies(page: Page): Promise<void> {
  await page.evaluate(() => {
    const game = window as unknown as { deadseed: Debug };
    const lookAround = (): void => {
      const { self, zombies } = game.deadseed;
      const distanceTo = ({ x, y }: { x: number; y: number }): number =>
        Math.hypot(x - self.x, y - self.y);
      const [target] = zombies
        .filter(({ isDead }) => !isDead)
        .sort((a, b) => distanceTo(a) - distanceTo(b));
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
}

export async function holdTrigger(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { button: 0 })));
}

export async function releaseTrigger(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup", { button: 0 })));
}
