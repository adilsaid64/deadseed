import type { StatsGained } from "@deadseed/shared/lobby";
import { expect, test } from "vitest";
import { hostMatches, saved, scores, startMatch, wait } from "./testing.ts";

hostMatches();

test("stats are saved when someone drops out, leaves or the match is shut down", async () => {
  const match = await startMatch("map-3");
  const [client, leaver] = [await match.joinAs("saver"), await match.joinAs("leaver")];
  client.reconnection.minUptime = 0;
  const gainsOf = (name: string): StatsGained[] =>
    saved.filter(({ account }) => account === name).map(({ gained }) => gained);
  await wait(1100);
  const rejoined = new Promise<void>((resolve) => client.onReconnect(() => resolve()));
  match.room.clients.find(({ sessionId }) => sessionId === client.sessionId)?.leave(4010);
  await rejoined;
  const oneSecond = { matches: 1, kills: 0, deaths: 0, secondsAlive: 1 };
  expect(gainsOf("saver")).toEqual([oneSecond]);
  const [squad] = match.room.state.squads;
  if (!squad) throw new Error("There are no squads");
  squad.points = 7;
  await leaver.leave();
  await wait(100);
  expect(gainsOf("leaver")).toEqual([oneSecond]);
  expect(scores).toContainEqual({ account: "leaver", score: 7 });

  await wait(1000);
  client.reconnection.enabled = false;
  await match.room.disconnect();
  // However often it is saved, it is still one match.
  expect(gainsOf("saver")).toEqual([oneSecond, { ...oneSecond, matches: 0 }]);
  expect(gainsOf("leaver")).toHaveLength(1);
}, 10_000);
