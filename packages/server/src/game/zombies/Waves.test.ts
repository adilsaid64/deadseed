import { createRandom, NOBODY, TICKS_PER_SECOND, ZombieKind } from "@deadseed/shared";
import { MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { personAt } from "../testing.ts";
import { waves } from "../tuning.ts";
import { Waves } from "./Waves.ts";

/** Four bases, held by whichever squads the test says, and a horde that only remembers its raids. */
function startWaves(...holders: number[]) {
  const { wave: state } = new MatchState();
  const raids: { building: number; kinds: readonly ZombieKind[] }[] = [];
  const horde = {
    isRaiding: false,
    raid: (building: number, _inside: unknown, kinds: readonly ZombieKind[]) => {
      raids.push({ building, kinds });
      horde.isRaiding = true;
    },
  };
  const bases = {
    of: (squad: number) =>
      new Set(holders.flatMap((holder, index) => (holder === squad ? [index] : []))),
    holderOf: (building: number) => holders[building] ?? NOBODY,
    middleOf: () => ({ x: 0, y: 0 }),
  };
  const beaten: number[] = [];
  const onBeaten = (squad: number): void => void beaten.push(squad);
  const theWaves = new Waves({ state, bases, horde, random: createRandom(1), onBeaten });
  const people = [personAt(0, 0)];
  const wait = (ticks: number, leaders: readonly number[] = [0]): void => {
    for (let tick = 0; tick < ticks; tick++) theWaves.step(leaders, people);
  };
  return { state, raids, beaten, horde, holders, people, wait };
}

const { firstAfter, ticksBetween, warning, size } = waves;

test("everyone is told which base is next, some time before the zombies set out", () => {
  const { state, raids, beaten, horde, wait } = startWaves(1, 0, 2, 3);
  wait(firstAfter - warning);
  expect(state.building).toBe(NOBODY);
  wait(1);
  expect(state).toMatchObject({ building: 1, secondsLeft: warning / TICKS_PER_SECOND });
  wait(warning - 1);
  expect(state).toMatchObject({ building: 1, secondsLeft: 0 });
  expect(raids).toEqual([{ building: 1, kinds: expect.any(Array) }]);
  // It stays that way until they are dead.
  wait(TICKS_PER_SECOND);
  expect(state.building).toBe(1);
  expect(beaten).toEqual([]);
  horde.isRaiding = false;
  wait(2);
  expect(state.building).toBe(NOBODY);
  expect(beaten).toEqual([0]);
});

test("each wave is bigger, and so are those for squads with more bases or people", () => {
  const sizes = (...holders: number[]) => {
    const { raids, horde, people, wait } = startWaves(...holders);
    const send = (ticks: number): number => {
      horde.isRaiding = false;
      wait(ticks);
      return raids.at(-1)?.kinds.length ?? 0;
    };
    return { first: send(firstAfter), second: send(ticksBetween), people, send, raids };
  };
  const { first, second, people, send, raids } = sizes(0);
  expect([first, second]).toEqual([size.startWith, size.startWith + size.perWave]);
  expect(raids[0]?.kinds).not.toContain(ZombieKind.Brute);
  expect(raids[1]?.kinds).toContain(ZombieKind.Brute);
  people.push(personAt(0, 0), personAt(0, 0, { squad: 1 }));
  expect(send(ticksBetween)).toBe(size.startWith + 2 * size.perWave + size.perExtraPerson);
  for (let more = 0; more < 20; more++) send(ticksBetween);
  expect(send(ticksBetween)).toBe(size.most);
  expect(sizes(0, 0, 0).first).toBe(size.startWith + 2 * size.perExtraBase);
});

test("a base that is still being attacked gets the next wave too", () => {
  const { raids, wait } = startWaves(0, 0, 0, 0);
  wait(firstAfter + 3 * ticksBetween);
  expect(new Set(raids.map(({ building }) => building)).size).toBe(1);
  expect(raids).toHaveLength(4);
});

test("a wave that is beaten during the warning for the next one still counts", () => {
  const { state, beaten, raids, horde, wait } = startWaves(0);
  wait(firstAfter + ticksBetween - warning / 2);
  expect(state.secondsLeft).toBeGreaterThan(0);
  horde.isRaiding = false;
  wait(2);
  expect(beaten).toEqual([0]);
  expect(state.building).toBe(0);
  wait(warning);
  expect(raids).toHaveLength(2);
  horde.isRaiding = false;
  wait(1);
  expect(beaten).toEqual([0, 0]);
});

test("they pick again if the base falls first, and wait while nobody has one", () => {
  const { state, raids, beaten, holders, wait } = startWaves(0, 1);
  wait(firstAfter - 1);
  expect(state.building).toBe(0);
  holders[0] = NOBODY;
  wait(1, [1]);
  expect(raids).toEqual([{ building: 1, kinds: expect.any(Array) }]);

  holders[1] = NOBODY;
  wait(1, []);
  expect(beaten).toEqual([]);

  const nobody = startWaves(NOBODY);
  nobody.wait(firstAfter * 2, []);
  expect(nobody.state.building).toBe(NOBODY);
  nobody.holders[0] = 0;
  nobody.wait(1);
  expect(nobody.state.secondsLeft).toBe(warning / TICKS_PER_SECOND);
});
