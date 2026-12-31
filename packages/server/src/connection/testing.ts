/** Real matches with real connections, for the tests in this folder. */

// First, so it is in place before the Colyseus client loads.
import "./recordFrames.ts";

import { matchMaker, Server } from "@colyseus/core";
import { Client, type Room as ClientRoom } from "@colyseus/sdk";
import { doorId, type GameMap, Phase, setDoor, TICKS_PER_SECOND } from "@deadseed/shared";
import type { StatsGained } from "@deadseed/shared/lobby";
import {
  Ask,
  type MatchState,
  type MemberState,
  type PlayerState,
} from "@deadseed/shared/messages";
import { afterAll, beforeAll, vi } from "vitest";
import { generateMap } from "../game/world/generateMap.ts";
import { type MatchOptions, MatchRoom } from "./MatchRoom.ts";
import { frames } from "./recordFrames.ts";
import type { StatsSaver } from "./Scorekeeper.ts";
import { signTicket, TicketCheck } from "./ticket.ts";
import { newTransport } from "./transport.ts";

export const SECRET = "a secret only the lobby and the match know";
export const TICK_MS = 1000 / TICKS_PER_SECOND;

const transport = newTransport();

/** Runs a real match server for the tests in a file. Call it once, at the top. */
export function hostMatches(): void {
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  beforeAll(async () => {
    MatchRoom.tickets = new TicketCheck(SECRET);
    server.define("match", MatchRoom);
    // Any free port, so test files can run side by side.
    await server.listen(0);
  });
  afterAll(() => server.gracefullyShutdown(false));
}

function address(): string {
  const at = transport.server?.address();
  if (!at || typeof at === "string") throw new Error("The match server isn't listening");
  return `http://localhost:${at.port}`;
}

export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const ticketFor = (account: string, name = "Someone"): string =>
  signTicket(SECRET, { account, name });

let strangers = 0;
/** All the stats that matches have saved. */
export const saved: { account: string; gained: StatsGained }[] = [];
export const scores: { account: string; score: number }[] = [];
const players: StatsSaver = {
  addStats: async (account, gained) => void saved.push({ account, gained }),
  saveScore: async (account, score) => void scores.push({ account, score }),
};

interface Match {
  readonly room: MatchRoom;
  /** As it is now, with every door open or shut. */
  readonly map: GameMap;
  join(ticket?: string): Promise<ClientRoom<unknown, MatchState>>;
  joinAs(account: string, name?: string): Promise<ClientRoom<unknown, MatchState>>;
  /** Without starting the match. */
  wait(account: string): Promise<ClientRoom<unknown, MatchState>>;
  member(client: ClientRoom<unknown, MatchState>): MemberState;
  /** Which player someone is. Their own browser is told too. */
  idOf(client: ClientRoom<unknown, MatchState>): string;
  player(client: ClientRoom<unknown, MatchState>): PlayerState;
}

export async function startMatch(
  mapCode: string,
  {
    mostZombies = 0,
    hasNests = false,
    hasWaves = false,
    secondsLong = 600,
    onOver = () => {},
  } = {},
): Promise<Match> {
  const options: MatchOptions = {
    mapCode,
    secretSeed: 1,
    mostZombies,
    hasNests,
    hasWaves,
    secondsLong,
    players,
    onOver,
  };
  const { roomId } = await matchMaker.createRoom("match", options);
  const room = matchMaker.getLocalRoomById(roomId) as unknown as MatchRoom;
  const entryOf = ({ sessionId }: ClientRoom<unknown, MatchState>): [string, MemberState] => {
    const entry = [...room.state.roster].find(([, member]) => member.sessionId === sessionId);
    if (!entry) throw new Error("They aren't in the match");
    return entry;
  };
  const enter = (ticket: string): Promise<ClientRoom<unknown, MatchState>> =>
    new Client(address()).joinById(roomId, { ticket });
  const join: Match["join"] = async (ticket = ticketFor(`someone-${strangers++}`)) => {
    const client = await enter(ticket);
    if (room.state.phase === Phase.Waiting) client.send(Ask.Start);
    await vi.waitUntil(() => room.state.players.has(entryOf(client)[0]));
    return client;
  };
  const map = generateMap(mapCode);
  return {
    room,
    get map() {
      map.doors.forEach((area, index) => {
        setDoor(map, area, room.state.doors.get(doorId(index))?.isOpen ?? false);
      });
      return map;
    },
    join,
    joinAs: (account, name) => join(ticketFor(account, name)),
    wait: (account) => enter(ticketFor(account, account)),
    member: (client) => entryOf(client)[1],
    player: (client) => {
      const player = room.state.players.get(entryOf(client)[0]);
      if (!player) throw new Error("They aren't playing yet");
      return player;
    },
    idOf: (client) => entryOf(client)[0],
  };
}

/** Every raw message sent to someone's browser since a moment. */
export function framesFor(client: ClientRoom<unknown, MatchState>, since: number): Buffer[] {
  return frames
    .filter(({ url, at }) => url.includes(client.sessionId) && at >= since)
    .map(({ bytes }) => bytes);
}

/** How a full-size number looks in a message. */
export function asBytes(value: number): Buffer {
  const bytes = Buffer.alloc(8);
  bytes.writeDoubleLE(value);
  return bytes;
}
