import {
  BIOME_IDS,
  createRandom,
  type GameMap,
  type Gun,
  hashText,
  Phase,
  type PlayerInput,
  type Point,
  packTiles,
} from "@deadseed/shared";
import {
  BuildingState,
  type DoorState,
  DoorwayState,
  FurnitureState,
  MapState,
  MatchState,
  type MemberState,
  type PlayerState,
  type ZombieState,
} from "@deadseed/shared/messages";
import { Doors } from "./Doors.ts";
import { Loot } from "./items/Loot.ts";
import { Roster } from "./Roster.ts";
import { Survivor } from "./Survivor.ts";
import { type Shootable, shoot } from "./shoot.ts";
import type { Tally } from "./Tally.ts";
import { fairness } from "./tuning.ts";
import { Bases, placeIn } from "./world/Bases.ts";
import { generateMap } from "./world/generateMap.ts";
import { Horde } from "./zombies/Horde.ts";
import { Zombie } from "./zombies/Zombie.ts";

export interface MatchSettings {
  /** Stays on the server. Browsers are sent the finished map instead. */
  readonly mapCode: string;
  /** Decides everything hidden, such as where zombies come from and what is lying around. */
  readonly secretSeed: number;
  readonly mostZombies: number;
}

/** What the game needs to know from the players' connections. */
export interface Players {
  /** What someone wants to do next, if they have said. */
  nextInput(id: string): PlayerInput | undefined;
  /** Where someone or something was on a player's screen when they sent their latest input. */
  whereSeenBy(id: string, target: ZombieState | PlayerState): Point;
}

/** The game itself. It knows nothing about connections, or about what each player may be sent. */
export class Match {
  readonly state = new MatchState();
  readonly map: GameMap;
  readonly #players: Players;
  readonly #horde: Horde;
  readonly #loot: Loot;
  readonly #roster: Roster;
  /** Everyone out in the world. Nobody is until the match starts. */
  readonly #survivors = new Map<string, Survivor>();
  readonly #bases: Bases;
  readonly #doors: Doors;
  #hasHadPlayers = false;

  constructor({ mapCode, secretSeed, mostZombies }: MatchSettings, players: Players) {
    this.#players = players;
    this.map = generateMap(mapCode);
    this.state.phase = Phase.Waiting;
    this.#roster = new Roster(this.state);
    this.#bases = new Bases(this.map, createRandom(hashText(`bases/${secretSeed}`)));
    this.#doors = new Doors(this.map, this.state.doors);
    const { size, artSeed, biome, tiles, buildings, doors, furniture } = this.map;
    this.state.map = new MapState().assign({
      size,
      artSeed,
      biome: BIOME_IDS.indexOf(biome),
      tiles: packTiles(tiles),
      buildings: buildings.map((building) => new BuildingState().assign(building)),
      doors: doors.map((door) => new DoorwayState().assign(door)),
      furniture: furniture.map((piece) => new FurnitureState().assign(piece)),
    });
    this.#horde = new Horde({
      map: this.map,
      doors: this.#doors,
      states: this.state.zombies,
      random: createRandom(secretSeed),
      mostAlive: mostZombies,
    });
    this.#loot = new Loot({
      map: this.map,
      states: this.state.groundItems,
      random: createRandom(hashText(`loot/${secretSeed}`)),
    });
  }

  get isEmpty(): boolean {
    return this.#roster.isEmpty;
  }

  /** Whether anyone has ever joined. */
  get hasHadPlayers(): boolean {
    return this.#hasHadPlayers;
  }

  /** Before the start they wait with everyone else. After it, they go straight in. */
  join(id: string, name: string): MemberState {
    this.#hasHadPlayers = true;
    const member = this.#roster.add(id, name);
    if (this.#isPlaying) this.#enter(id);
    return member;
  }

  /** For when someone's connection drops, and when it is back. They keep their place. */
  setAway(id: string, isAway: boolean): void {
    this.#roster.setAway(id, isAway);
  }

  /** Squads are settled once the match starts. */
  changeSquad(id: string, squad: number): void {
    if (!this.#isPlaying) this.#roster.changeSquad(id, squad);
  }

  /** Only the host can, and only once. */
  start(id: string): void {
    if (this.#isPlaying || id !== this.state.host) return;
    this.state.phase = Phase.Playing;
    for (const each of this.#roster.ids) this.#enter(each);
  }

  /** What someone has done since this was last asked for. Nothing if they haven't played. */
  takeTally(id: string): Tally | undefined {
    return this.#survivors.get(id)?.takeTally();
  }

  /** The doors that someone may be told about. */
  doorsKnownTo(id: string): ReadonlySet<DoorState> {
    const player = this.state.players.get(id);
    return player ? this.#doors.knownTo(player, player.home) : new Set();
  }

  /** What they carried stays behind, so nobody can leave with the only rifle. */
  leave(id: string): void {
    const survivor = this.#survivors.get(id);
    if (survivor) this.#dropEverything(survivor);
    this.#survivors.delete(id);
    this.state.players.delete(id);
    this.#roster.remove(id);
  }

  /** Moves the whole game forward by one tick. */
  step(): void {
    if (!this.#isPlaying) return;
    for (const [id, survivor] of this.#survivors) this.#act(id, survivor);
    const survivors = [...this.#survivors.values()];
    this.#doors.step(
      this.#living,
      this.#horde.living.map(({ state }) => state),
    );
    this.#horde.step(survivors);
    this.#loot.step(survivors.map(({ state }) => state));
    this.#bringBackTheDead();
  }

  /**
   * Each player earns one step a tick, and can save up a few to catch up after a hiccup. So however
   * many inputs someone sends, they never move faster than the rules allow.
   */
  #act(id: string, survivor: Survivor): void {
    survivor.countTick();
    survivor.ticksOwed = Math.min(survivor.ticksOwed + 1, fairness.catchUpTicks);
    while (survivor.ticksOwed > 0) {
      const input = this.#players.nextInput(id);
      if (!input) break;
      const fired = survivor.act(input, this.map);
      if (fired) this.#shoot(id, survivor, fired);
      this.#handleItems(survivor, input);
      if (input.repair) this.#doors.repair(survivor);
      survivor.ticksOwed--;
    }
    if (survivor.isAlive) this.#loot.collectAmmo(survivor.state, survivor.pouch);
  }

  #handleItems({ bag, isAlive, state }: Survivor, { drop, pickUp }: PlayerInput): void {
    if (pickUp) this.#loot.pickUp(state, bag);
    const dropped = drop && isAlive ? bag.takeFromHands() : undefined;
    if (dropped) this.#loot.drop([{ item: dropped, count: 1 }], state);
  }

  #dropEverything(survivor: Survivor): void {
    this.#loot.drop(survivor.loseEverything(), survivor.state);
  }

  /** Bullets don't care whose side anyone is on. */
  #shoot(id: string, shooter: Survivor, gun: Gun): void {
    const targets: Shootable[] = [
      ...this.#living.filter((person) => person !== shooter),
      ...this.#horde.living,
    ];
    const hit = shoot({
      map: this.map,
      doors: this.#doors,
      from: shooter.state,
      gun,
      targets,
      whereSeen: ({ state }) => this.#players.whereSeenBy(id, state),
    });
    for (const victim of hit) {
      if (victim instanceof Zombie && !victim.isAlive) shooter.countKill();
    }
  }

  get #living(): Survivor[] {
    return [...this.#survivors.values()].filter(({ isAlive }) => isAlive);
  }

  get #isPlaying(): boolean {
    return this.state.phase === Phase.Playing;
  }

  #enter(id: string): void {
    const squad = this.#roster.squadOf(id);
    const survivor = new Survivor({
      ...this.#placeFor(squad),
      squad,
      base: this.#bases.of(squad),
      onDeath: (dead) => this.#dropEverything(dead),
    });
    this.#survivors.set(id, survivor);
    this.state.players.set(id, survivor.state);
  }

  #bringBackTheDead(): void {
    for (const survivor of this.#survivors.values()) {
      if (survivor.canReturn) survivor.returnAt(this.#placeFor(survivor.squad));
    }
  }

  /** In their base, away from any zombies and enemies in there, but not from friends. */
  #placeFor(squad: number): Point {
    const people = this.#living;
    const enemies = people.filter((person) => person.squad !== squad);
    return placeIn(this.map, this.#bases.of(squad), {
      people: people.map(({ state }) => state),
      dangers: [...enemies, ...this.#horde.living].map(({ state }) => state),
    });
  }
}
