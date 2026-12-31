import type { Page } from "@playwright/test";
import type { Debug } from "./players.ts";

interface Map {
  readonly size: number;
  readonly tiles: Record<number, number>;
  readonly buildings: readonly { x: number; y: number; width: number; height: number }[];
  readonly doors: readonly {
    readonly building: number;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }[];
}
type Game = Window & { deadseed: Debug & { map: Map } };

const KEYS = { left: "KeyA", right: "KeyD", up: "KeyW", down: "KeyS" } as const;
const TILE_SIZE = 40;
/** How fast people walk. */
const PIXELS_PER_MS = 0.182;
const [GRASS, ROAD, FLOOR, DOOR] = [0, 1, 5, 7];
const DRY = [GRASS, ROAD, FLOOR];

/** Goes out to the middle of the map, which is always clear, or as far from it as asked. */
export async function walkToSquare(page: Page, across = 0): Promise<void> {
  const size = await page.evaluate(() => (window as unknown as Game).deadseed.map.size);
  const middle = (size / 2) * TILE_SIZE;
  await walkTo(page, { x: middle + across, y: middle });
}

/**
 * Walks to a place by the shortest dry way, like someone at the keyboard. Zombies may kill them on
 * the way, and then they set off again from wherever they come back.
 */
export async function walkTo(page: Page, goal: { x: number; y: number }): Promise<void> {
  const giveUpAt = Date.now() + 45_000;
  while (Date.now() < giveUpAt) {
    const route = await page.evaluate(findRoute, {
      goal,
      dry: DRY,
      DOOR,
      TILE_SIZE,
    });
    if (!route) throw new Error(`There is no way to ${goal.x}, ${goal.y} on foot`);
    const hasArrived = await page.evaluate(follow, {
      route: [...route, goal],
      KEYS,
      offCourse: TILE_SIZE * 3,
      giveUpAt,
      TILE_SIZE,
      PIXELS_PER_MS,
    });
    if (hasArrived) return;
  }
  throw new Error("Never got there");
}

/** The key for a direction with room to walk, as people can start right beside a wall. */
export async function keyWithRoom(page: Page): Promise<string> {
  const key = await page.evaluate(
    ({ KEYS, TILE_SIZE, dry }) => {
      const { map, self } = (window as unknown as Game).deadseed;
      const [x, y] = [Math.floor(self.x / TILE_SIZE), Math.floor(self.y / TILE_SIZE)];
      const ways = [
        { key: KEYS.down, across: 0, down: 1 },
        { key: KEYS.up, across: 0, down: -1 },
        { key: KEYS.right, across: 1, down: 0 },
        { key: KEYS.left, across: -1, down: 0 },
      ];
      return ways.find(({ across, down }) =>
        dry.includes(map.tiles[(y + down) * map.size + x + across] ?? -1),
      )?.key;
    },
    { KEYS, TILE_SIZE, dry: DRY },
  );
  if (!key) throw new Error("They are shut in on every side");
  return key;
}

/** Runs in the browser. Returns the middle of each tile along the way. */
function findRoute({
  goal,
  dry,
  DOOR,
  TILE_SIZE,
}: {
  goal: { x: number; y: number };
  dry: number[];
  DOOR: number;
  TILE_SIZE: number;
}): { x: number; y: number }[] | undefined {
  const { bases, map, self, squad } = (window as unknown as Game).deadseed;
  const indexOf = ({ x, y }: { x: number; y: number }): number =>
    Math.floor(y / TILE_SIZE) * map.size + Math.floor(x / TILE_SIZE);
  const [start, end] = [indexOf(self), indexOf(goal)];
  const isGoalIn = (building: number): boolean => {
    const area = map.buildings[building];
    if (!area) return false;
    const [x, y] = [goal.x / TILE_SIZE - area.x, goal.y / TILE_SIZE - area.y];
    return x >= 0 && y >= 0 && x < area.width && y < area.height;
  };
  // Those that nobody holds open too, but nobody would go through a nest to get somewhere else.
  const open = bases
    .filter(({ building, holder }) => holder === squad || isGoalIn(building))
    .map(({ building }) => building);
  const openDoors = map.doors.filter(({ building }) => open.includes(building));
  const opensForThem = (index: number): boolean => {
    const [x, y] = [index % map.size, Math.floor(index / map.size)];
    const isAt = (door: Map["doors"][number]): boolean =>
      x >= door.x && x < door.x + door.width && y >= door.y && y < door.y + door.height;
    return map.tiles[index] === DOOR && openDoors.some(isAt);
  };
  // Backwards from the goal, so that following it gives the route in order.
  const next = new Map<number, number>([[end, end]]);
  for (const index of next.keys()) {
    if (index === start) break;
    for (const step of [1, -1, map.size, -map.size]) {
      const beside = index + step;
      const isOpen =
        dry.includes(map.tiles[beside] ?? -1) || opensForThem(beside) || beside === start;
      if (isOpen && !next.has(beside)) next.set(beside, index);
    }
  }
  if (!next.has(start)) return undefined;
  const route = [];
  for (let index = start; index !== end; ) {
    index = next.get(index) ?? end;
    route.push({
      x: ((index % map.size) + 0.5) * TILE_SIZE,
      y: (Math.floor(index / map.size) + 0.5) * TILE_SIZE,
    });
  }
  return route;
}

/** Runs in the browser. Returns whether they got there, rather than ending up far off the route. */
function follow({
  route,
  KEYS,
  offCourse,
  giveUpAt,
  TILE_SIZE,
  PIXELS_PER_MS,
}: {
  route: { x: number; y: number }[];
  KEYS: Record<"left" | "right" | "up" | "down", string>;
  offCourse: number;
  giveUpAt: number;
  TILE_SIZE: number;
  PIXELS_PER_MS: number;
}): Promise<boolean> {
  const press = (code: string, isDown: boolean): void => {
    window.dispatchEvent(new KeyboardEvent(isDown ? "keydown" : "keyup", { code, repeat: true }));
  };
  return new Promise((resolve) => {
    const finish = (hasArrived: boolean): void => {
      for (const code of Object.values(KEYS)) press(code, false);
      resolve(hasArrived);
    };
    let last = performance.now();
    const step = (): void => {
      const now = performance.now();
      // A slow browser moves them further between frames, so stopping exactly would never work.
      const mostOff = Math.min(TILE_SIZE / 2, Math.max(10, (now - last) * PIXELS_PER_MS));
      last = now;
      const { self } = (window as unknown as Game).deadseed;
      const [stop] = route;
      const [across, down] = [(stop?.x ?? self.x) - self.x, (stop?.y ?? self.y) - self.y];
      press(KEYS.left, across < -mostOff / 2);
      press(KEYS.right, across > mostOff / 2);
      press(KEYS.up, down < -mostOff / 2);
      press(KEYS.down, down > mostOff / 2);
      if (Math.hypot(across, down) < mostOff) route.shift();
      if (route.length === 0) finish(true);
      else if (Date.now() > giveUpAt || Math.hypot(across, down) > offCourse) finish(false);
      else requestAnimationFrame(step);
    };
    step();
  });
}
