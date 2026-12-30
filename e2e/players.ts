import type { Browser, BrowserContextOptions, Page } from "@playwright/test";

/** What the game shows the tests. See `exposeToTests`. */
export interface Debug {
  sessionId: string;
  self: { x: number; y: number; aim: number; coat: number };
  visible: { x: number; y: number; coat: number }[];
  zombies: { x: number; y: number; isDead: boolean; hits: number }[];
  bloodDrops: number;
  shots: number;
  health: number;
  dashCooldownTicks: number;
  drift: number;
  fps: number;
}

export interface Player {
  readonly page: Page;
  /** Every raw message the match has sent this browser. */
  readonly received: Buffer[];
  readonly errors: string[];
}

export async function openGame(
  browser: Browser,
  options: BrowserContextOptions = {},
): Promise<Player> {
  const page = await (await browser.newContext(options)).newPage();
  const received: Buffer[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (line) => {
    if (line.type() === "error" || line.text().includes("diverge")) errors.push(line.text());
  });
  page.on("websocket", (socket) => {
    if (!socket.url().includes("sessionId")) return;
    socket.on("framereceived", ({ payload }) => received.push(Buffer.from(payload)));
  });
  return { page, received, errors };
}

export const debug = (page: Page): Promise<Debug> =>
  page.evaluate(() => (window as unknown as { deadseed: Debug }).deadseed);

export async function waitForMatch({ page }: Player): Promise<void> {
  await page.waitForFunction(() => "deadseed" in window, undefined, { timeout: 20_000 });
}
