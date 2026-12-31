import type { Room as ClientRoom } from "@colyseus/sdk";
import { Item, Phase, tuning } from "@deadseed/shared";
import { Ask, CloseReason, InputState } from "@deadseed/shared/messages";
import { expect, test } from "vitest";
import { framesFor, hostMatches, SECRET, saved, startMatch, TICK_MS, wait } from "./testing.ts";
import { signTicket } from "./ticket.ts";

hostMatches();

test("a full match has 12 different coats, and a leaver's coat is given out again", async () => {
  const match = await startMatch("map-3");
  const clients = await Promise.all(Array.from({ length: 12 }, () => match.join()));
  const coats = (): number[] =>
    [...match.room.state.roster.values()].map(({ coat }) => coat).sort((a, b) => a - b);
  const all = Array.from({ length: 12 }, (_, coat) => coat);
  expect(coats()).toEqual(all);
  await clients[4]?.leave();
  await wait(100);
  expect(coats()).toHaveLength(11);
  await match.join();
  expect(coats()).toEqual(all);
});

test("in the waiting room you can change squad, and only the host can start", async () => {
  const match = await startMatch("map-3");
  const [host, friend, third] = [
    await match.wait("ann"),
    await match.wait("bob"),
    await match.wait("cat"),
  ];
  const squads = (): number[] => [host, friend, third].map((each) => match.member(each).squad);
  expect(squads()).toEqual([0, 0, 0]);
  third.send(Ask.ChangeSquad, 1);
  for (const nonsense of [-1, 4, 1.5, 99, "2", null, undefined])
    friend.send(Ask.ChangeSquad, nonsense);
  await wait(50);
  expect(squads()).toEqual([0, 0, 1]);
  friend.send(Ask.ChangeSquad, 3);
  friend.send(Ask.Start);
  await wait(100);
  expect(squads()).toEqual([0, 3, 1]);
  expect(match.room.state.players.size).toBe(0);
  expect(host.state.roster.size).toBe(3);

  // Someone has to be able to start it.
  await host.leave();
  await wait(50);
  expect(match.room.state.host).toBe(match.idOf(friend));
  friend.send(Ask.Start);
  await wait(150);
  expect(match.room.state.players.size).toBe(2);
  expect(friend.state.phase).toBe(Phase.Playing);
  expect(friend.state.players.get(match.idOf(friend))?.health).toBe(100);
  friend.send(Ask.ChangeSquad, 2);
  await wait(50);
  expect(match.member(friend).squad).toBe(3);
  // Leaving before the start isn't a match played.
  expect(saved.filter(({ account }) => account === "ann")).toHaveLength(0);
}, 10_000);

test("when the host drops out, someone who is still there can start the match", async () => {
  const match = await startMatch("map-3");
  const [host, friend] = [await match.wait("ann"), await match.wait("bob")];
  host.reconnection.enabled = false;
  const [hostId, friendId] = [match.idOf(host), match.idOf(friend)];
  const dropHost = (): void =>
    match.room.clients.find(({ sessionId }) => sessionId === host.sessionId)?.leave(1001);
  dropHost();
  await wait(100);
  // Their place is kept, but not the job.
  expect(match.room.state.roster.has(hostId)).toBe(true);
  expect(match.room.state.host).toBe(friendId);

  await match.wait("ann");
  await wait(50);
  expect(match.room.state.host).toBe(friendId);
  await friend.leave();
  await wait(50);
  expect(match.room.state.host).toBe(hostId);
});

test("tickets are needed, work once, and can't be forged", async () => {
  const match = await startMatch("map-3");
  const ann = { account: "ann", name: "Ann" };
  const ticket = signTicket(SECRET, ann);
  await match.join(ticket);
  await expect(match.join(ticket)).rejects.toThrow("No valid ticket");
  await expect(match.join("")).rejects.toThrow("No valid ticket");
  await expect(match.join(signTicket("some other secret", ann))).rejects.toThrow("No valid ticket");
  await expect(match.join(signTicket(SECRET, ann, Date.now() - 60_000))).rejects.toThrow("ticket");
});

test("a dropped player gets the same place back", async () => {
  const match = await startMatch("map-3");
  const client = await match.join();
  client.reconnection.minUptime = 0;
  await wait(100);
  match.player(client).x += 20;
  const { x } = match.player(client);
  const rejoined = new Promise<void>((resolve) => client.onReconnect(() => resolve()));
  match.room.clients[0]?.leave(4010);
  await rejoined;
  await wait(100);
  expect(match.room.state.roster.size).toBe(1);
  expect(match.player(client).x).toBe(x);
  expect(client.state.players.get(match.idOf(client))?.x).toBe(x);
}, 10_000);

/** Waits to be told why the match closed a connection. */
const closed = (client: ClientRoom): Promise<number> =>
  new Promise((resolve) => client.onLeave((code) => resolve(code)));

test("joining again takes over the same player, and closes the old connection", async () => {
  const match = await startMatch("map-3");
  const [first, watcher] = [await match.joinAs("ann"), await match.join()];
  await wait(100);
  const id = match.idOf(first);
  const player = match.player(first);
  player.bag[1] = Item.Rifle;
  const { x, y } = player;
  const { coat } = match.member(first);
  const reason = closed(first);

  const second = await match.joinAs("ann");
  expect(await reason).toBe(CloseReason.PlayingElsewhere);
  await wait(100);
  expect(match.idOf(second)).toBe(id);
  expect(match.room.state.roster.size).toBe(2);
  const own = second.state.players.get(id);
  expect(own).toMatchObject({ x, y, health: 100 });
  expect(second.state.roster.get(id)).toMatchObject({ coat, sessionId: second.sessionId });
  expect([...(own?.bag ?? [])].slice(0, 2)).toEqual([Item.Pistol, Item.Rifle]);

  const sender = second.input({ type: InputState });
  sender.data.moveX = 1;
  for (let sent = 0; sent < 20; sent++) {
    sender.send();
    await wait(TICK_MS);
  }
  expect(Math.abs(match.player(second).x - x)).toBeGreaterThan(20);
  // Neither the account nor either connection is any of the others' business.
  const mentions = (text: string): boolean =>
    framesFor(watcher, 0).some((bytes) => bytes.includes(text));
  for (const secret of ["ann", first.sessionId, second.sessionId]) {
    expect(mentions(secret)).toBe(false);
  }
}, 10_000);

test("someone who refreshed the page carries on, but not someone who left for good", async () => {
  const match = await startMatch("map-3");
  const first = await match.joinAs("ann");
  first.reconnection.enabled = false;
  await wait(100);
  const id = match.idOf(first);
  match.player(first).bag[1] = Item.Medkit;
  match.room.clients[0]?.leave(1001);
  await wait(100);
  expect(match.room.clients.length).toBe(0);
  expect(match.room.state.roster.size).toBe(1);

  const second = await match.joinAs("ann");
  await wait(150);
  expect(match.idOf(second)).toBe(id);
  expect(second.state.players.get(id)?.bag[1]).toBe(Item.Medkit);
  expect(match.room.state.roster.size).toBe(1);

  await second.leave();
  await wait(100);
  expect(match.room.state.roster.size).toBe(0);
  const third = await match.joinAs("ann");
  await wait(100);
  expect(match.idOf(third)).not.toBe(id);
}, 10_000);

test("a full match turns strangers away, but still lets its own players back in", async () => {
  const match = await startMatch("map-3");
  const accounts = Array.from({ length: tuning.match.mostPlayers }, (_, index) => `full-${index}`);
  expect(match.room.vacancy).toEqual({ isOpen: true, players: 0 });
  await Promise.all(accounts.map((account) => match.joinAs(account)));
  expect(match.room.vacancy).toEqual({ isOpen: false, players: tuning.match.mostPlayers });
  await expect(match.joinAs("a-stranger")).rejects.toMatchObject({ code: CloseReason.Full });
  await match.joinAs("full-3");
  await wait(100);
  expect(match.room.state.roster.size).toBe(tuning.match.mostPlayers);
}, 10_000);

test("everyone hears about a new name", async () => {
  const match = await startMatch("map-3");
  const [watcher, first] = [await match.join(), await match.joinAs("named", "Zelda")];
  const id = match.idOf(first);
  await wait(100);
  expect(watcher.state.roster.get(id)?.name).toBe("Zelda");
  await match.joinAs("named", "Link");
  await wait(100);
  expect(watcher.state.roster.get(id)?.name).toBe("Link");
}, 10_000);
