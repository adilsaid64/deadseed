import {
  BIOME_IDS,
  createRandom,
  type GameMap,
  type Gun,
  hashText,
  type PlayerInput,
  type Point,
  packTiles,
  pickFrom,
  traceShots,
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
import { Loot } from "./items/Loot.ts";
import { Survivor } from "./Survivor.ts";
import { newTally, type Tally } from "./Tally.ts";
import { fairness, gunDamage } from "./tuning.ts";
import { generateMap } from "./world/generateMap.ts";
import { safestSpawnPoint, spawnPoint } from "./world/spawnPoint.ts";
import { Horde } from "./zombies/Horde.ts";
import type { Zombie } from "./zombies/Zombie.ts";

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
  /** Where a zombie was on someone's screen when they sent their latest input. */
  whereSeenBy(id: string, zombie: ZombieState): Point;
}

/** The game itself. It knows nothing about connections, or about what each player may be sent. */
export class Match {
  readonly state = new MatchState();
  readonly map: GameMap;
  readonly #players: Players;
  readonly #horde: Horde;
  readonly #loot: Loot;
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
    this.#loot = new Loot({
      map: this.map,
      states: this.state.groundItems,
      random: createRandom(hashText(`loot/${secretSeed}`)),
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
    const survivor = new Survivor({
      ...place,
      coat: this.#pickCoat(),
      onDeath: (dead) => this.#dropBag(dead),
    });
    this.#survivors.set(id, survivor);
    this.state.players.set(id, survivor.state);
    this.state.playerCount = this.#survivors.size;
    return survivor.state;
  }

  /** What someone has done since this was last asked for. */
  takeTally(id: string): Tally {
    return this.#survivors.get(id)?.takeTally() ?? newTally();
  }

  /** What they carried stays behind, so nobody can leave with the only rifle. */
  leave(id: string): void {
    const survivor = this.#survivors.get(id);
    if (survivor) this.#dropBag(survivor);
    this.#survivors.delete(id);
    this.state.players.delete(id);
    this.state.playerCount = this.#survivors.size;
  }

  /** Moves the whole game forward by one tick. */
  step(): void {
    for (const [id, survivor] of this.#survivors) this.#act(id, survivor);
    const survivors = [...this.#survivors.values()];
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
      survivor.ticksOwed--;
    }
  }

  #handleItems({ bag, isAlive, state }: Survivor, { drop, pickUp }: PlayerInput): void {
    if (pickUp) this.#loot.pickUp(state, bag);
    const dropped = drop && isAlive ? bag.takeFromHands() : undefined;
    if (dropped) this.#loot.drop([dropped], state);
  }

  #dropBag(survivor: Survivor): void {
    this.#loot.drop(survivor.loseEverything(), survivor.state);
  }

  /** Judged by where the shooter saw each zombie, so good aim counts on a slow connection. */
  #shoot(id: string, shooter: Survivor, gun: Gun): void {
    const targets = this.#horde.living.map((zombie) => ({
      ...this.#players.whereSeenBy(id, zombie.state),
      hitRadius: tuning.zombies[zombie.state.kind].hitRadius,
      zombie,
    }));
    // Several pellets hitting the same zombie count as one bigger hit.
    const damage = new Map<Zombie, number>();
    for (const { target } of traceShots(this.map, shooter.state, gun, targets)) {
      if (!target) continue;
      damage.set(target.zombie, (damage.get(target.zombie) ?? 0) + gunDamage[gun]);
    }
    for (const [zombie, total] of damage) {
      zombie.hurt(total, shooter.state.aim, this.map);
      if (!zombie.isAlive) shooter.countKill();
    }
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
