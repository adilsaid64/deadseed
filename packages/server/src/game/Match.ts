import {
  BIOME_IDS,
  createRandom,
  type Doorway,
  doorwaysOf,
  type GameMap,
  type Gun,
  hashText,
  NOBODY,
  Phase,
  type PlayerInput,
  type Point,
  packTiles,
  TICKS_PER_SECOND,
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
import { Bases } from "./Bases.ts";
import { Contest } from "./Contest.ts";
import { Doors } from "./Doors.ts";
import { Loot } from "./items/Loot.ts";
import { Roster } from "./Roster.ts";
import { Survivor } from "./Survivor.ts";
import { shoot } from "./shoot.ts";
import type { Tally } from "./Tally.ts";
import { conquest, fairness, survival } from "./tuning.ts";
import { generateMap } from "./world/generateMap.ts";
import { findOutskirts } from "./world/outskirts.ts";
import { furthestFrom, townSquare } from "./world/places.ts";
import { Horde } from "./zombies/Horde.ts";
import { Waves } from "./zombies/Waves.ts";
import { Zombie } from "./zombies/Zombie.ts";

export interface MatchSettings {
  /** Stays on the server. Browsers are sent the finished map instead. */
  readonly mapCode: string;
  /** Decides everything hidden, such as where zombies come from and what is lying around. */
  readonly secretSeed: number;
  /** Not counting those in nests. */
  readonly mostZombies: number;
  /** Whether zombies sleep in the bases that nobody holds. */
  readonly hasNests: boolean;
  /** Whether zombies attack the bases that squads hold. */
  readonly hasWaves: boolean;
  /** It can end sooner. */
  readonly secondsLong: number;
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
  readonly #contest: Contest;
  readonly #outskirts: readonly Point[];
  readonly #waves: Waves;
  readonly #hasWaves: boolean;
  #hasHadPlayers = false;
  #ticksWaited = 0;

  constructor(settings: MatchSettings, players: Players) {
    const { mapCode, secretSeed, mostZombies, hasNests, hasWaves, secondsLong } = settings;
    this.#players = players;
    this.map = generateMap(mapCode);
    this.state.phase = Phase.Waiting;
    this.state.startsIn = conquest.longestWaitSeconds;
    this.#roster = new Roster(this.state);
    this.#bases = new Bases({
      map: this.map,
      states: this.state.bases,
      random: createRandom(hashText(`bases/${secretSeed}`)),
      onNewHolder: (building, holder) => this.#changeHands(building, holder),
    });
    this.#doors = new Doors(this.map, this.state.doors, this.#bases);
    this.#contest = new Contest(this.state, this.#bases, secondsLong);
    this.#outskirts = findOutskirts(this.map);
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
      hasNests,
    });
    this.#hasWaves = hasWaves;
    this.#waves = new Waves({
      state: this.state.wave,
      bases: this.#bases,
      horde: this.#horde,
      random: createRandom(hashText(`waves/${secretSeed}`)),
      onBeaten: (squad) => this.#contest.countWave(squad),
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

  /** Once it is, everything stays as it was at the end. */
  get isOver(): boolean {
    return this.state.phase === Phase.Over;
  }

  /** Whether there is enough of it left for someone new. */
  get isWorthJoining(): boolean {
    if (this.#isWaiting) return true;
    return this.#isPlaying && this.state.secondsLeft >= conquest.leastSecondsToJoin;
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
    if (this.#isWaiting) this.#roster.changeSquad(id, squad);
  }

  /** Only the host can, and only once. */
  start(id: string): void {
    if (this.#isWaiting && id === this.state.host) this.#begin();
  }

  /** Strangers wait together, so nobody can hold them all up by not starting it. */
  #wait(): void {
    this.#ticksWaited = this.isEmpty ? 0 : this.#ticksWaited + 1;
    const seconds = Math.floor(this.#ticksWaited / TICKS_PER_SECOND);
    this.state.startsIn = conquest.longestWaitSeconds - seconds;
    if (this.state.startsIn === 0) this.#begin();
  }

  #begin(): void {
    this.state.phase = Phase.Playing;
    for (const each of this.#roster.ids) this.#enter(each);
    for (const building of this.#bases.spare) this.#horde.infest(building, this.#living);
  }

  /** What someone has done since this was last asked for. Nothing if they haven't played. */
  takeTally(id: string): Tally | undefined {
    return this.#survivors.get(id)?.takeTally();
  }

  /** The points someone's squad has earned since they came. Nothing if they haven't played. */
  scoreOf(id: string): number | undefined {
    const survivor = this.#survivors.get(id);
    return survivor && this.#pointsOf(survivor.squad) - survivor.pointsBefore;
  }

  /** The doors that someone may be told about. */
  doorsKnownTo(id: string): ReadonlySet<DoorState> {
    const survivor = this.#survivors.get(id);
    return survivor ? this.#doors.knownTo(survivor) : new Set();
  }

  /** If a wave is after one of their bases, so that they may be told about it. */
  isWarnedOfWave(id: string): boolean {
    const survivor = this.#survivors.get(id);
    return survivor !== undefined && this.#bases.of(survivor.squad).has(this.state.wave.building);
  }

  /** What they carried stays behind, so nobody can leave with the only rifle. */
  leave(id: string): void {
    const survivor = this.#survivors.get(id);
    if (survivor) this.#dropEverything(survivor);
    this.#survivors.delete(id);
    this.state.players.delete(id);
    this.#roster.remove(id);
    if (survivor && this.#isPlaying && !this.#hasAnyone(survivor.squad)) {
      this.#bases.abandon(survivor.squad);
    }
  }

  /** Moves the whole game forward by one tick. */
  step(): void {
    if (this.#isWaiting) this.#wait();
    if (!this.#isPlaying) return;
    for (const [id, survivor] of this.#survivors) this.#act(id, survivor);
    const survivors = [...this.#survivors.values()];
    this.#doors.step(
      this.#living,
      this.#horde.living.map(({ state }) => state),
    );
    if (this.#hasWaves) this.#waves.step(this.#contest.leadersWithBases, survivors);
    this.#horde.step(survivors);
    this.#loot.step(survivors.map(({ state }) => state));
    this.#bringBackTheDead();
    this.#bases.step(
      this.#living,
      this.#horde.living.map(({ state }) => state),
    );
    if (this.#contest.step(this.#squadsPlaying)) this.state.phase = Phase.Over;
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
      const fired = survivor.act(input, this.map, this.#doorsOpenTo(survivor));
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
    const targets: (Survivor | Zombie)[] = [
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
      if (victim.isAlive) continue;
      if (victim instanceof Zombie) shooter.countKill();
      else if (victim.squad !== shooter.squad) this.#contest.countKill(shooter.squad);
    }
  }

  get #living(): Survivor[] {
    return [...this.#survivors.values()].filter(({ isAlive }) => isAlive);
  }

  get #isWaiting(): boolean {
    return this.state.phase === Phase.Waiting;
  }

  get #isPlaying(): boolean {
    return this.state.phase === Phase.Playing;
  }

  get #squadsPlaying(): number {
    return new Set([...this.#survivors.values()].map(({ squad }) => squad)).size;
  }

  /** For whenever a base has a new holder, or none. */
  #changeHands(building: number, holder: number): void {
    this.#doors.replace(building);
    if (holder === NOBODY) this.#horde.infest(building, this.#living);
    else this.#horde.leaveNest(building, this.#living);
  }

  #pointsOf(squad: number): number {
    return this.state.squads[squad]?.points ?? 0;
  }

  #hasAnyone(squad: number): boolean {
    return [...this.#survivors.values()].some((survivor) => survivor.squad === squad);
  }

  #doorsOpenTo({ squad }: Survivor): readonly Doorway[] {
    return doorwaysOf(this.#bases.openTo(squad), this.map.doors);
  }

  #enter(id: string): void {
    const squad = this.#roster.squadOf(id);
    this.#bases.settle(squad);
    // They have only one base, unless they are joining late.
    const newcomer = { squad, state: townSquare(this.map) };
    const survivor = new Survivor({
      ...(this.#placeInBase(newcomer) ?? this.#placeOutside(squad)),
      squad,
      pointsBefore: this.#pointsOf(squad),
      onDeath: (dead) => this.#dropEverything(dead),
    });
    this.#survivors.set(id, survivor);
    this.state.players.set(id, survivor.state);
  }

  /** In a base of theirs if they can, or at the edge of the map if that takes too long. */
  #bringBackTheDead(): void {
    for (const survivor of this.#survivors.values()) {
      if (survivor.ticksDead < survival.ticksDead) continue;
      const hasWaited = survivor.ticksDead >= survival.ticksDeadWithoutBase;
      const place =
        this.#placeInBase(survivor) ?? (hasWaited ? this.#placeOutside(survivor.squad) : undefined);
      if (place) survivor.returnAt(place);
    }
  }

  #placeInBase(person: Pick<Survivor, "squad"> & { readonly state: Point }): Point | undefined {
    return this.#bases.placeFor(person, this.#living, {
      people: this.#living.map(({ state }) => state),
      dangers: this.#dangersTo(person.squad),
    });
  }

  #placeOutside(squad: number): Point {
    return furthestFrom(this.#dangersTo(squad), this.#outskirts);
  }

  #dangersTo(squad: number): Point[] {
    const enemies = this.#living.filter((person) => person.squad !== squad);
    return [...enemies, ...this.#horde.living].map(({ state }) => state);
  }
}
