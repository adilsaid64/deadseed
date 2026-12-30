import { type Client, Room, ServerError } from "@colyseus/core";
import { StateView } from "@colyseus/schema";
import { canSee, TICKS_PER_SECOND, tuning } from "@deadseed/shared";
import {
  type GroundItemState,
  InputState,
  type MatchState,
  OWNER_ONLY,
  type PlayerState,
  type ZombieState,
} from "@deadseed/shared/messages";
import { Match, type MatchSettings } from "../game/Match.ts";
import { fairness } from "../game/tuning.ts";
import { limits } from "./limits.ts";
import type { TicketCheck } from "./ticket.ts";

export interface MatchOptions extends MatchSettings {
  readonly onOver: () => void;
}

const { finestMove } = tuning.player;

/** Connects players to a match, and tells each of them only what they can see. */
export class MatchRoom extends Room<{ state: MatchState; input: InputState }> {
  /** One server runs one match, so there is only ever one of these. */
  static tickets: TicketCheck | undefined;

  static override async onAuth(_token: string, options: { ticket?: unknown }): Promise<boolean> {
    if (!MatchRoom.tickets?.accept(options.ticket)) throw new ServerError(403, "No valid ticket");
    return true;
  }

  override maxClients = tuning.match.mostPlayers;
  override autoDispose = false;
  override patchRate = 1000 / TICKS_PER_SECOND;
  override maxMessagesPerSecond = limits.messagesPerSecond;

  override inputs = this.defineInput(InputState, {
    bufferMaxSize: limits.inputsHeld,
    sanitize: {
      moveX: [-finestMove, finestMove],
      moveY: [-finestMove, finestMove],
      aim: [-Math.PI, Math.PI],
      slot: [0, tuning.bag.places - 1],
    },
  });

  #match!: Match;
  #ticksEmpty = 0;

  override onCreate({ onOver, ...settings }: MatchOptions): void {
    const history = this.allowRewindState({ maxRewindMs: limits.furthestRewindMs });
    this.#match = new Match(settings, {
      nextInput: (id) => this.inputs.get(id).next(),
      whereSeenBy: (id, zombie) => history.lastSeenBy(id).read(zombie, ["x", "y"]),
    });
    this.state = this.#match.state;
    history.attachAll(this.state.zombies, { fields: ["x", "y"] });
    this.setFixedTimestep(() => {
      this.#match.step();
      this.#countEmptyTicks();
      if (this.#isAbandoned()) onOver();
    }, TICKS_PER_SECOND);
  }

  override onJoin(client: Client): void {
    const player = this.#match.join(client.sessionId);
    client.view = new StateView();
    client.view.add(player);
    client.view.add(player, OWNER_ONLY);
  }

  override onDrop(client: Client): void {
    // They are sent everything in their view the moment they rejoin, by when it would be out of date.
    const own = this.state.players.get(client.sessionId);
    for (const thing of this.#everythingHidden()) {
      if (thing !== own) client.view?.remove(thing);
    }
    // This fails when the time runs out, or the match is closing. Colyseus then calls onLeave.
    this.allowReconnection(client, limits.rejoinSeconds).catch(() => {});
  }

  override onLeave(client: Client): void {
    this.#match.leave(client.sessionId);
  }

  /**
   * This has to happen right before sending. Any earlier, and someone could move out of sight in
   * between.
   */
  override onBeforePatch(): void {
    for (const client of this.clients) {
      const viewer = this.state.players.get(client.sessionId);
      if (viewer && client.view) this.#showWhatIsVisible(viewer, client.view);
    }
  }

  /** Anything out of sight is taken out of a player's view, so nothing about it is sent at all. */
  #showWhatIsVisible(viewer: PlayerState, view: StateView): void {
    for (const other of this.#everythingHidden()) {
      if (other === viewer) continue;
      const isVisible = canSee(viewer, other, this.#match.map, fairness.earlySend);
      if (isVisible === view.has(other)) continue;
      if (isVisible) view.add(other);
      else view.remove(other);
    }
  }

  /** Everything that players are only told about while they can see it. */
  #everythingHidden(): (PlayerState | ZombieState | GroundItemState)[] {
    const { players, zombies, groundItems } = this.state;
    return [...players.values(), ...zombies.values(), ...groundItems.values()];
  }

  #countEmptyTicks(): void {
    this.#ticksEmpty = this.#match.isEmpty ? this.#ticksEmpty + 1 : 0;
  }

  /** True for a single tick, so the match only ends once. */
  #isAbandoned(): boolean {
    const seconds = this.#match.hasStarted ? limits.emptySeconds : limits.neverJoinedSeconds;
    return this.#ticksEmpty === seconds * TICKS_PER_SECOND;
  }
}
