import { AMMO, ammoLeft, Condition, type GameMap } from "@deadseed/shared";
import type {
  GroundItemState,
  MatchState,
  PlayerState,
  ZombieState,
} from "@deadseed/shared/messages";
import type { Marker } from "../art/Minimap.ts";
import type { Seen } from "./Crowd.ts";
import type { Prediction } from "./prediction.ts";

interface Inside {
  readonly id: string;
  readonly self: Marker & { readonly aim: number };
  readonly own: PlayerState;
  readonly people: readonly (Marker & { readonly name: string })[];
  readonly zombies: readonly Seen<ZombieState>[];
  readonly items: readonly GroundItemState[];
  /** How many are flying through the air. */
  readonly bloodDrops: number;
  readonly prediction: Prediction;
  readonly map: GameMap;
  readonly doors: MatchState["doors"];
  readonly zoom: number;
  readonly fps: number;
}

/** Lets the browser tests see what is going on. Never used in the real game. */
export function exposeToTests(inside: Inside): void {
  const { own, people, zombies, items, doors, prediction, ...rest } = inside;
  const deadseed = {
    ...rest,
    visible: people,
    zombies: zombies.map(({ x, y, being }) => ({
      x,
      y,
      isDead: being.condition === Condition.Dead,
      hits: being.hits,
    })),
    items: items.map(({ item, count, x, y }) => ({ item, count, x, y })),
    home: rest.map.buildings[own.home],
    doors: Object.fromEntries(
      [...doors].map(([id, { health, isOpen }]) => [id, { health, isOpen }]),
    ),
    bag: [...own.bag],
    holding: prediction.selfNow().holding,
    ammo: Object.fromEntries(AMMO.map((ammo) => [ammo, ammoLeft(ammo, own, prediction.selfNow())])),
    shots: prediction.selfNow().shots,
    health: own.health,
    dashCooldownTicks: own.dashCooldownTicks,
    drift: prediction.drift().peak,
  };
  Object.assign(window, { deadseed });
}
