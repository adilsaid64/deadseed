import { type Area, type GameMap, isLandmark, type Landmark, Phase } from "@deadseed/shared";
import type { MemberState, PlayerState } from "@deadseed/shared/messages";
import type { MatchConnection } from "./connect.ts";

/** You, in the match. */
export interface Self {
  readonly id: string;
  readonly member: MemberState;
}

/** You, once you are out in the world. */
export interface PlayingSelf extends Self {
  /** What the server says about you. */
  readonly player: PlayerState;
}

/** Which of the people in the match is you. Only your own entry says which connection it is for. */
export function findSelf({ state, sessionId }: MatchConnection): Self | undefined {
  for (const [id, member] of state.roster ?? []) {
    if (member.sessionId === sessionId) return { id, member };
  }
  return undefined;
}

/** Nothing until the match has started, and the server has said where you are. */
export function findPlayingSelf(room: MatchConnection): PlayingSelf | undefined {
  const self = findSelf(room);
  const player = self && room.state.players?.get(self.id);
  return player && { ...self, player };
}

/** Whether enough has arrived to show the waiting room, or the match if that has started. */
export function hasArrived(room: MatchConnection): boolean {
  const isWaiting = room.state.phase === Phase.Waiting;
  return Boolean(isWaiting ? findSelf(room) : findPlayingSelf(room));
}

/** The base of your squad. */
export interface Home extends Area {
  /** Its place in the map's list of buildings. */
  readonly index: number;
  readonly kind: Landmark;
}

/** Only you are told which base is yours. */
export function homeOf({ player }: PlayingSelf, map: GameMap): Home {
  const building = map.buildings[player.home];
  if (!building || !isLandmark(building.kind)) throw new Error("You have no base");
  const { x, y, width, height, kind } = building;
  return { index: player.home, kind, x, y, width, height };
}
