import { type Client, matchMaker, Room, ServerError } from "@colyseus/core";
import { StateView } from "@colyseus/schema";
import { canSee, TICKS_PER_SECOND, tuning } from "@deadseed/shared";
import {
  Ask,
  CloseReason,
  type GroundItemState,
  InputState,
  type MatchState,
  OWNER_ONLY,
  type PlayerState,
  type ZombieState,
} from "@deadseed/shared/messages";
import { Match, type MatchSettings } from "../game/Match.ts";
import { fairness } from "../game/tuning.ts";
import type { Vacancy } from "../hosting/vacancy.ts";
import { limits } from "./limits.ts";
import { Scorekeeper, type StatsSaver } from "./Scorekeeper.ts";
import { type Seat, Seats } from "./Seats.ts";
import type { Identity, TicketCheck } from "./ticket.ts";

export interface MatchOptions extends MatchSettings {
  readonly players: StatsSaver;
  readonly onOver: () => void;
}

const { mostPlayers } = tuning.match;
const { finestMove } = tuning.player;

/** Connects players to a match, and tells each of them only what they can see. */
export class MatchRoom extends Room<{ state: MatchState; input: InputState }> {
  /** One server runs one match, so there is only ever one of these. */
  static tickets: TicketCheck | undefined;

  static override async onAuth(_token: string, options: { ticket?: unknown }): Promise<Identity> {
    const identity = MatchRoom.tickets?.accept(options.ticket);
    if (!identity) throw new ServerError(403, "No valid ticket");
    return identity;
  }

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
  #scorekeeper!: Scorekeeper;
  readonly #seats = new Seats(mostPlayers);
  #ticksEmpty = 0;
  #ticksOver = 0;
  #isClosing = false;

  override onCreate({ onOver, players, ...settings }: MatchOptions): void {
    this.#scorekeeper = new Scorekeeper(players);
    const history = this.allowRewindState({ maxRewindMs: limits.furthestRewindMs });
    this.#match = new Match(settings, {
      nextInput: (id) => this.inputs.get(this.#seats.sessionOf(id)).next(),
      whereSeenBy: (id, target) =>
        history.lastSeenBy(this.#seats.sessionOf(id)).read(target, ["x", "y"]),
    });
    this.state = this.#match.state;
    history.attachAll(this.state.zombies, { fields: ["x", "y"] });
    history.attachAll(this.state.players, { fields: ["x", "y"] });
    this.#whenAsked(Ask.ChangeSquad, (id, squad) => {
      if (typeof squad === "number") this.#match.changeSquad(id, squad);
    });
    this.#whenAsked(Ask.Start, (id) => this.#match.start(id));
    this.setFixedTimestep(() => {
      this.#match.step();
      this.#ticksEmpty = this.#match.isEmpty ? this.#ticksEmpty + 1 : 0;
      if (this.#match.isOver) this.#ticksOver++;
      if (this.#isClosing || !(this.#isAbandoned || this.#isFinished)) return;
      this.#isClosing = true;
      onOver();
    }, TICKS_PER_SECOND);
  }

  /** For the lobby, which sends people to matches with room in them. */
  get vacancy(): Vacancy {
    const players = this.#seats.all().length;
    const isOpen = players < mostPlayers && this.#match.isWorthJoining && !this.#isClosing;
    return { isOpen, players };
  }

  /** Whatever comes with it is straight from someone's browser, so it could be anything. */
  #whenAsked(ask: string, answer: (playerId: string, sent: unknown) => void): void {
    this.onMessage(ask, (client, sent: unknown) => {
      const seat = this.#seats.of(client);
      if (seat) answer(seat.playerId, sent);
    });
  }

  /** Someone who was already playing carries on as they were. */
  override onJoin(client: Client, _options: unknown, { account, name }: Identity): void {
    const isNew = !this.#seats.has(account);
    if (isNew && this.#match.isOver) throw new ServerError(CloseReason.Over, "The match is over");
    const seat = this.#seats.take(account, client);
    if (!seat) throw new ServerError(CloseReason.Full, "The match is full");
    const member = this.state.roster.get(seat.playerId) ?? this.#match.join(seat.playerId, name);
    member.assign({ name, sessionId: client.sessionId });
    this.#match.setAway(seat.playerId, false);
    client.view = new StateView();
    client.view.add(member, OWNER_ONLY);
    this.#showThemself(seat, client.view);
  }

  override onDrop(client: Client): void {
    const seat = this.#seats.of(client);
    if (!seat) return;
    // They are sent everything in their view the moment they rejoin, by when it would be out of date.
    const own = this.state.players.get(seat.playerId);
    for (const thing of this.#everythingHidden()) {
      if (thing !== own) client.view?.remove(thing);
    }
    for (const door of this.state.doors.values()) client.view?.remove(door);
    client.view?.remove(this.state.wave);
    // This fails when the time runs out, or the match is closing. Colyseus then calls onLeave.
    const reconnection = this.allowReconnection(client, limits.rejoinSeconds);
    reconnection.catch(() => {});
    this.#seats.hold(client, () => reconnection.reject(new Error("They came back another way")));
    this.#match.setAway(seat.playerId, true);
    void this.#saveStats(seat);
  }

  override onReconnect(client: Client): void {
    const seat = this.#seats.resume(client);
    if (seat) this.#match.setAway(seat.playerId, false);
  }

  override async onLeave(client: Client): Promise<void> {
    const seat = this.#seats.of(client);
    if (!seat) return;
    const saving = this.#saveStats(seat);
    this.#match.leave(seat.playerId);
    this.#seats.free(seat);
    await saving;
  }

  /** Closing waits for this, so nobody's stats are lost when AWS shuts the match down. */
  override async onDispose(): Promise<void> {
    for (const seat of this.#seats.all()) void this.#saveStats(seat);
    await this.#scorekeeper.finish();
  }

  async #saveStats({ account, playerId }: Seat): Promise<void> {
    const tally = this.#match.takeTally(playerId);
    const score = this.#match.scoreOf(playerId);
    if (!tally || score === undefined) return;
    await this.#scorekeeper.save(account, tally, score);
  }

  /**
   * This has to happen right before sending. Any earlier, and someone could move out of sight in
   * between.
   */
  override onBeforePatch(): void {
    for (const client of this.clients) {
      const seat = this.#seats.of(client);
      const viewer = seat && this.state.players.get(seat.playerId);
      if (!viewer || !client.view) continue;
      this.#showThemself(seat, client.view);
      this.#showWhatIsVisible(viewer, client.view);
      this.#showDoors(seat, client.view);
      show(client.view, this.state.wave, this.#match.isWarnedOfWave(seat.playerId));
    }
  }

  /** Everything about their own player, once they are out in the world. */
  #showThemself({ playerId }: Seat, view: StateView): void {
    const player = this.state.players.get(playerId);
    if (!player || view.has(player)) return;
    view.add(player);
    view.add(player, OWNER_ONLY);
  }

  /** Anything out of sight is taken out of a player's view, so nothing about it is sent at all. */
  #showWhatIsVisible(viewer: PlayerState, view: StateView): void {
    for (const other of this.#everythingHidden()) {
      if (other === viewer) continue;
      show(view, other, canSee(viewer, other, this.#match.map, fairness.earlySend));
    }
  }

  #showDoors({ playerId }: Seat, view: StateView): void {
    const known = this.#match.doorsKnownTo(playerId);
    for (const door of this.state.doors.values()) show(view, door, known.has(door));
  }

  /** Everything that players are only told about while they can see it. Doors have their own rules. */
  #everythingHidden(): (PlayerState | ZombieState | GroundItemState)[] {
    const { players, zombies, groundItems } = this.state;
    return [...players.values(), ...zombies.values(), ...groundItems.values()];
  }

  get #isAbandoned(): boolean {
    const seconds = this.#match.hasHadPlayers ? limits.emptySeconds : limits.neverJoinedSeconds;
    return this.#ticksEmpty >= seconds * TICKS_PER_SECOND;
  }

  /** Once everyone has had time to see who won. */
  get #isFinished(): boolean {
    return this.#ticksOver >= limits.resultsSeconds * TICKS_PER_SECOND;
  }
}

/** Starts a match, for a server that has `MatchRoom` defined as "match". */
export async function openMatch(options: MatchOptions): Promise<MatchRoom> {
  const { roomId } = await matchMaker.createRoom("match", options);
  const room = matchMaker.getLocalRoomById(roomId);
  if (!(room instanceof MatchRoom)) throw new Error("The match didn't open here");
  return room;
}

/** Starts or stops telling someone about something. */
function show(view: StateView, thing: Parameters<StateView["add"]>[0], isShown: boolean): void {
  if (isShown === view.has(thing)) return;
  if (isShown) view.add(thing);
  else view.remove(thing);
}
