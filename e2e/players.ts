import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { WORLD_HEADER } from "../packages/lobby/src/local/worldHeader.ts";

/** What the game shows the tests. See `exposeToTests`. */
export interface Debug {
  id: string;
  self: { x: number; y: number; aim: number; coat: number };
  visible: { x: number; y: number; coat: number; name: string }[];
  zombies: { x: number; y: number; isDead: boolean; hits: number }[];
  bloodDrops: number;
  items: { item: number; count: number; x: number; y: number }[];
  /** The first base your squad holds, in tiles. */
  home: { kind: number; x: number; y: number; width: number; height: number };
  squad: number;
  /** Each says which of the map's buildings it is. -1 is nobody. */
  bases: { building: number; holder: number; taker: number; taken: number; zombies: number }[];
  /** By squad. */
  points: number[];
  /** The doors you know about, by their place in the map's list. */
  doors: Record<string, { health: number; isOpen: boolean }>;
  bag: number[];
  holding: number;
  ammo: Record<number, number>;
  shots: number;
  health: number;
  dashCooldownTicks: number;
  drift: number;
  zoom: number;
  fps: number;
}

export interface Player {
  readonly page: Page;
  /** Only people in the same one can meet. */
  readonly world: string;
  /** Every raw message the match has sent this browser. */
  readonly received: Buffer[];
  readonly errors: string[];
}

/** Part of what Colyseus warns when a browser and the server disagree about where you are. */
export const DISAGREEMENT = "prediction is diverging";

/** Opens the game for someone new, in a world of their own unless they have a friend to meet. */
export async function openGame(
  browser: Browser,
  options: BrowserContextOptions = {},
  { world }: Pick<Player, "world"> = { world: crypto.randomUUID() },
): Promise<Player> {
  const extraHTTPHeaders = { [WORLD_HEADER]: world };
  const page = await (await browser.newContext({ ...options, extraHTTPHeaders })).newPage();
  const received: Buffer[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (line) => {
    if (line.type() === "error" || line.text().includes(DISAGREEMENT)) errors.push(line.text());
  });
  page.on("websocket", (socket) => {
    if (!socket.url().includes("sessionId")) return;
    socket.on("framereceived", ({ payload }) => received.push(Buffer.from(payload)));
  });
  return { page, world, received, errors };
}

export const debug = (page: Page): Promise<Debug> =>
  page.evaluate(() => (window as unknown as { deadseed: Debug }).deadseed);

export async function waitForMatch({ page }: Player): Promise<void> {
  await page.waitForFunction(() => "deadseed" in window, undefined, { timeout: 20_000 });
}

/** Starts matches until one suits the test. */
export async function playUntil(
  browser: Browser,
  suits: (page: Page) => Promise<boolean>,
  options: BrowserContextOptions = {},
): Promise<Player> {
  while (true) {
    const player = await openGame(browser, options);
    await createMatch(player);
    if (await suits(player.page)) return player;
    await player.page.context().close();
  }
}

export async function createMatch(player: Player): Promise<void> {
  await player.page.goto("/");
  await player.page.getByRole("button", { name: "Play", exact: true }).click();
  await player.page.getByRole("button", { name: "Start" }).click();
  await waitForMatch(player);
}
