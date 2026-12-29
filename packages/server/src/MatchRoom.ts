import { type Client, Room, ServerError } from "@colyseus/core";
import { StateView } from "@colyseus/schema";
import {
  canSee,
  type GameMap,
  generateMap,
  spawnPoint,
  stepPlayer,
  TICKS_PER_SECOND,
  tuning,
} from "@deadseed/shared";
import { MatchState, MoveInput, OWNER_ONLY, PlayerState } from "@deadseed/shared/messages";
import { limits } from "./limits.ts";
import type { TicketCheck } from "./ticket.ts";

export interface MatchOptions {
  readonly mapCode: string;
  readonly onOver: () => void;
}

/** Runs one match. It decides everything, and tells each player only what they can see. */
export class MatchRoom extends Room<{ state: MatchState; input: MoveInput }> {
  /** One server runs one match, so there is only ever one of these. */
  static tickets: TicketCheck | undefined;

  static override async onAuth(_token: string, options: { ticket?: unknown }): Promise<boolean> {
    if (!MatchRoom.tickets?.accept(options.ticket)) throw new ServerError(403, "No valid ticket");
    return true;
  }

  override state = new MatchState();
  override maxClients = limits.mostPlayers;
  override autoDispose = false;
  override patchRate = 1000 / TICKS_PER_SECOND;
  override maxMessagesPerSecond = limits.messagesPerSecond;

  override inputs = this.defineInput(MoveInput, {
    bufferMaxSize: limits.inputsHeld,
    sanitize: { moveX: [-1, 1], moveY: [-1, 1], aim: [-Math.PI, Math.PI] },
  });

  #map!: GameMap;
  #joinedSoFar = 0;
  #ticksEmpty = 0;
  readonly #ticksOwed = new Map<string, number>();

  override onCreate(options: MatchOptions): void {
    this.#map = generateMap(options.mapCode);
    this.state.mapCode = options.mapCode;
    this.setFixedTimestep(() => {
      this.#movePlayers();
      if (this.#isAbandoned()) options.onOver();
    }, TICKS_PER_SECOND);
  }

  override onJoin(client: Client): void {
    const player = new PlayerState();
    const { x, y } = spawnPoint(this.#map, this.#joinedSoFar++);
    player.assign({
      x,
      y,
      aim: 0,
      headingX: 1,
      headingY: 0,
      dashTicksLeft: 0,
      dashCooldownTicks: 0,
    });
    this.state.players.set(client.sessionId, player);
    this.state.playerCount = this.state.players.size;

    client.view = new StateView();
    client.view.add(player);
    client.view.add(player, OWNER_ONLY);
  }

  override onDrop(client: Client): void {
    // They are sent everything in their view the moment they rejoin, by when it would be out of date.
    for (const player of this.state.players.values()) {
      if (player !== this.state.players.get(client.sessionId)) client.view?.remove(player);
    }
    // This fails when the time runs out, or the match is closing. Colyseus then calls onLeave.
    this.allowReconnection(client, limits.rejoinSeconds).catch(() => {});
  }

  override onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
    this.state.playerCount = this.state.players.size;
    this.#ticksOwed.delete(client.sessionId);
  }

  /**
   * Each player earns one step a tick, and can save up a few to catch up after a hiccup. So however
   * many inputs someone sends, they never move faster than the rules allow.
   */
  #movePlayers(): void {
    for (const [sessionId, player] of this.state.players) {
      const inputs = this.inputs.get(sessionId);
      let owed = Math.min((this.#ticksOwed.get(sessionId) ?? 0) + 1, limits.catchUpTicks);
      while (owed > 0) {
        const input = inputs.next();
        if (!input) break;
        stepPlayer(player, input, this.#map);
        owed--;
      }
      this.#ticksOwed.set(sessionId, owed);
    }
  }

  /**
   * Hidden players are taken out of a player's view, so nothing about them is sent at all. This has
   * to happen right before sending. Any earlier, and someone could move out of sight in between.
   */
  override onBeforePatch(): void {
    for (const client of this.clients) {
      const viewer = this.state.players.get(client.sessionId);
      if (!viewer || !client.view) continue;
      for (const other of this.state.players.values()) {
        if (other === viewer) continue;
        const isVisible = canSee(viewer, other, this.#map, tuning.vision.earlySend);
        if (isVisible === client.view.has(other)) continue;
        if (isVisible) client.view.add(other);
        else client.view.remove(other);
      }
    }
  }

  #isAbandoned(): boolean {
    this.#ticksEmpty = this.state.players.size === 0 ? this.#ticksEmpty + 1 : 0;
    const seconds = this.#joinedSoFar === 0 ? limits.neverJoinedSeconds : limits.emptySeconds;
    return this.#ticksEmpty === seconds * TICKS_PER_SECOND;
  }
}
