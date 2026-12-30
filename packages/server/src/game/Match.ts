import {
  BIOME_IDS,
  createRandom,
  type GameMap,
  type PlayerInput,
  type Point,
  packTiles,
  pickFrom,
  takeTurn,
  traceShot,
  tuning,
} from "@deadseed/shared";
import {
  BuildingState,
  FurnitureState,
  MapState,
  MatchState,
  type PlayerState,
  type ZombieState,
} from "@deadseed/shared/messages";
import { Survivor } from "./Survivor.ts";
import { fairness, gunDamage } from "./tuning.ts";
import { generateMap } from "./world/generateMap.ts";
import { safestSpawnPoint, spawnPoint } from "./world/spawnPoint.ts";
import { Horde } from "./zombies/Horde.ts";

export interface MatchSettings {
  /** Stays on the server. Browsers are sent the finished map instead. */
  readonly mapCode: string;
  /** Decides everything hidden, such as where zombies come from. */
  readonly secretSeed: number;
  readonly mostZombies: number;
}

/** What the game needs to know from the players' connections. */
export interface Players {
  /** What someone wants to do next, if they have said. */
  nextInput(id: string): PlayerInput | undefined;
  /** Where a zombie was on someone's screen when they sent their latest input. */
  whereSeenBy(id: string, zombie: ZombieState): Point;
}

/** The game itself. It knows nothing about connections, or about what each player may be sent. */
export class Match {
  readonly state = new MatchState();
  readonly map: GameMap;
  readonly #players: Players;
  readonly #horde: Horde;
  readonly #survivors = new Map<string, Survivor>();
  #joinedSoFar = 0;

  constructor({ mapCode, secretSeed, mostZombies }: MatchSettings, players: Players) {
    this.#players = players;
    this.map = generateMap(mapCode);
    const { size, artSeed, biome, tiles, buildings, furniture } = this.map;
    this.state.map = new MapState().assign({
      size,
      artSeed,
      biome: BIOME_IDS.indexOf(biome),
      tiles: packTiles(tiles),
      buildings: buildings.map((building) => new BuildingState().assign(building)),
      furniture: furniture.map((piece) => new FurnitureState().assign(piece)),
    });
    this.#horde = new Horde({
      map: this.map,
      states: this.state.zombies,
      random: createRandom(secretSeed),
      mostAlive: mostZombies,
    });
  }

  get isEmpty(): boolean {
    return this.#survivors.size === 0;
  }

  get hasStarted(): boolean {
    return this.#joinedSoFar > 0;
  }

  join(id: string): PlayerState {
    const place = spawnPoint(this.map, this.#joinedSoFar++);
    const survivor = new Survivor({ ...place, coat: this.#pickCoat() });
    this.#survivors.set(id, survivor);
    this.state.players.set(id, survivor.state);
    this.state.playerCount = this.#survivors.size;
    return survivor.state;
  }

  leave(id: string): void {
    this.#survivors.delete(id);
    this.state.players.delete(id);
    this.state.playerCount = this.#survivors.size;
  }

  /** Moves the whole game forward by one tick. */
  step(): void {
    for (const [id, survivor] of this.#survivors) this.#act(id, survivor);
    this.#horde.step([...this.#survivors.values()]);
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
      const hasFired = takeTurn(survivor.state, input, this.map);
      if (hasFired) this.#shoot(id, survivor.state);
      survivor.ticksOwed--;
    }
  }

  /** Judged by where the shooter saw each zombie, so good aim counts on a slow connection. */
  #shoot(id: string, shooter: PlayerState): void {
    const targets = this.#horde.living.map((zombie) => ({
      ...this.#players.whereSeenBy(id, zombie.state),
      hitRadius: tuning.zombies[zombie.state.kind].hitRadius,
      zombie,
    }));
    const { target } = traceShot(this.map, shooter, shooter.gun, targets);
    target?.zombie.hurt(gunDamage[shooter.gun], shooter.aim, this.map);
  }

  #bringBackTheDead(): void {
    for (const survivor of this.#survivors.values()) {
      if (!survivor.canReturn) continue;
      const living = [...this.#survivors.values()].filter(({ isAlive }) => isAlive);
      const place = safestSpawnPoint(this.map, {
        people: living.map(({ state }) => state),
        dangers: this.#horde.living.map(({ state }) => state),
      });
      survivor.returnAt(place);
    }
  }

  /** Picked at random, so a coat says nothing about when someone joined. */
  #pickCoat(): number {
    const taken = new Set([...this.state.players.values()].map(({ coat }) => coat));
    const free = Array.from({ length: tuning.match.mostPlayers }, (_, coat) => coat).filter(
      (coat) => !taken.has(coat),
    );
    return pickFrom(free, Math.random());
  }
}
