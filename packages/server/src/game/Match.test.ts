import { Condition, createRandom, Gun, type PlayerInput, tuning } from "@deadseed/shared";
import { expect, test } from "vitest";
import { Match } from "./Match.ts";
import { gunDamage, zombieKinds } from "./tuning.ts";

const still: PlayerInput = { moveX: 0, moveY: 0, aim: 0, dash: false, shoot: false };

/** A match with no network. Everyone sees zombies exactly where they are. */
function startMatch(nextInput: (match: Match, id: string) => PlayerInput, secretSeed = 1): Match {
  const answered = new Set<string>();
  const match: Match = new Match(
    { mapCode: "map-3", secretSeed, mostZombies: 60 },
    {
      // One input each tick.
      nextInput: (id) => {
        if (answered.delete(id)) return undefined;
        answered.add(id);
        return nextInput(match, id);
      },
      whereSeenBy: (_id, { x, y }) => ({ x, y }),
    },
  );
  return match;
}

/** Stands still, and shoots at the nearest zombie. */
function defend(match: Match, id: string): PlayerInput {
  const self = match.state.players.get(id);
  if (!self) return still;
  const [nearest] = [...match.state.zombies.values()]
    .filter(({ condition }) => condition === Condition.Up)
    .map(({ x, y }) => ({ x, y, distance: Math.hypot(x - self.x, y - self.y) }))
    .sort((a, b) => a.distance - b.distance);
  if (!nearest) return still;
  const aim = Math.atan2(nearest.y - self.y, nearest.x - self.x);
  return { ...still, aim, shoot: nearest.distance < 200 };
}

test("someone who shoots back outlives someone who doesn't", () => {
  const secondsAlive = (play: (match: Match, id: string) => PlayerInput): number => {
    const match = startMatch(play);
    const player = match.join("someone");
    let ticks = 0;
    while (player.condition === Condition.Up && ticks < 30 * 60) {
      match.step();
      ticks++;
    }
    return ticks / 30;
  };
  expect(secondsAlive(() => still)).toBeLessThan(40);
  expect(secondsAlive(defend)).toBe(60);
});

test("a zombie takes as many shots as its health needs", () => {
  const match = startMatch(defend);
  const player = match.join("someone");
  const isAnyDead = (): boolean =>
    [...match.state.zombies.values()].some(({ condition }) => condition === Condition.Dead);
  while (!isAnyDead()) match.step();
  const [dead] = [...match.state.zombies.values()].filter(
    ({ condition }) => condition === Condition.Dead,
  );
  if (!dead) throw new Error("No zombie died");
  expect(dead.hits).toBe(Math.ceil(zombieKinds[dead.kind].health / gunDamage[Gun.Pistol]));
  expect(player.shots).toBeGreaterThanOrEqual(dead.hits);
});

test("the same inputs always play out the same way, including dying and coming back", () => {
  const play = (): number[] => {
    const random = createRandom(3);
    const direction = (): number => Math.floor(random() * 3) - 1;
    const match = startMatch(() => ({
      ...still,
      moveX: direction(),
      moveY: direction(),
      dash: random() < 0.02,
      shoot: random() < 0.1,
    }));
    const players = ["one", "two", "three"].map((id) => match.join(id));
    const history: number[] = [];
    let returned = 0;
    let wasDead = false;
    for (let tick = 0; tick < 30 * 60; tick++) {
      match.step();
      for (const { x, y, health } of players) history.push(x, y, health);
      for (const { x, y, hits } of match.state.zombies.values()) history.push(x, y, hits);
      const isDead = players[0]?.condition === Condition.Dead;
      if (wasDead && !isDead) returned++;
      wasDead = isDead;
    }
    expect(returned).toBeGreaterThan(0);
    return history;
  };
  expect(play()).toEqual(play());
});

test("people come and go", () => {
  const match = startMatch(() => still);
  expect([match.isEmpty, match.hasStarted]).toEqual([true, false]);
  expect(match.join("one").health).toBe(tuning.player.mostHealth);
  expect([match.isEmpty, match.hasStarted, match.state.playerCount]).toEqual([false, true, 1]);
  match.leave("one");
  expect([match.isEmpty, match.hasStarted, match.state.playerCount]).toEqual([true, true, 0]);
});
