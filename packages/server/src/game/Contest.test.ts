import { NOBODY, TICKS_PER_SECOND } from "@deadseed/shared";
import { MatchState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { Contest } from "./Contest.ts";
import { conquest } from "./tuning.ts";

/** A contest where each squad holds as many of the four bases as the test says. */
function startContest(secondsLong: number, ...held: number[]) {
  const state = new MatchState();
  const bases = {
    count: 4,
    of: (squad: number) => new Set(Array.from({ length: held[squad] ?? 0 }, (_, index) => index)),
  };
  const contest = new Contest(state, bases, secondsLong);
  const run = (seconds: number): boolean[] =>
    Array.from({ length: seconds * TICKS_PER_SECOND }, () => contest.step(2));
  const points = (): number[] => state.squads.map((squad) => squad.points);
  return { contest, held, points, run, state };
}

test("one base earns nothing, and each one more earns a point a second", () => {
  const { points, run, state } = startContest(600, 0, 1, 2, 3);
  expect(run(10)).not.toContain(true);
  expect(points()).toEqual([0, 0, 10, 20]);
  expect(state).toMatchObject({ secondsLeft: 590, winner: NOBODY });
});

test("whoever has every base wins at once, whatever the points", () => {
  const { contest, held, run, state } = startContest(600, 0, 3, 1, 0);
  run(60);
  held.splice(0, 4, 4, 0, 0, 0);
  expect(contest.step(2)).toBe(true);
  expect(state.winner).toBe(0);
});

test("with nobody to beat, holding every base isn't the end, unless there was someone", () => {
  const { contest, points, state } = startContest(600, 4);
  for (let tick = 0; tick < TICKS_PER_SECOND; tick++) expect(contest.step(1)).toBe(false);
  expect(points()[0]).toBe(3);
  expect(state.winner).toBe(NOBODY);
  // They leave as soon as they have lost.
  expect(contest.step(2)).toBe(true);
  const quit = startContest(600, 3, 1);
  quit.contest.step(2);
  quit.held.splice(0, 2, 4, 0);
  expect(quit.contest.step(1)).toBe(true);
});

test("those in front are the ones with the most points, out of those with a base", () => {
  const { contest, held, state } = startContest(600, 1, 1, 0, 1);
  expect(contest.leadersWithBases).toEqual([0, 1, 3]);
  held[3] = 2;
  expect(contest.leadersWithBases).toEqual([3]);
  for (const [squad, points] of [5, 9, 20, 9].entries()) {
    state.squads[squad]?.assign({ points });
  }
  held[3] = 1;
  expect(contest.leadersWithBases).toEqual([1, 3]);
  held.fill(0);
  expect(contest.leadersWithBases).toEqual([]);
});

test("a squad that beats a wave gets points, and is told", () => {
  const { contest, state } = startContest(600, 1, 1);
  contest.countWave(1);
  expect(state.squads[1]).toMatchObject({ points: conquest.pointsPerWave, wavesBeaten: 1 });
  expect(state.squads[0]).toMatchObject({ points: 0, wavesBeaten: 0 });
});

test("when time runs out the most points wins, then the most bases, or else nobody", () => {
  const winnerOf = (held: number[], killsBy: number[] = []): number => {
    const { contest, run, state } = startContest(10, ...held);
    for (const squad of killsBy) contest.countKill(squad);
    const steps = run(10);
    expect(steps.indexOf(true)).toBe(steps.length - 1);
    expect(state.secondsLeft).toBe(0);
    return state.winner;
  };
  expect(winnerOf([1, 1, 2, 0])).toBe(2);
  expect(winnerOf([1, 1, 1, 1], [3])).toBe(3);
  expect(winnerOf([0, 1, 0, 0])).toBe(1);
  expect(winnerOf([1, 1, 1, 1])).toBe(NOBODY);
  expect(winnerOf([1, 1, 2, 0], [0, 0, 0])).toBe(0);
  expect(conquest.pointsPerKill * 2).toBe(10);
  // Ten points each, but one of them has more bases.
  expect(winnerOf([1, 1, 2, 0], [0, 0])).toBe(2);
});
