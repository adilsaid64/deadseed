import { Condition, type GameMap } from "@deadseed/shared";
import type { PlayerState, ZombieState } from "@deadseed/shared/messages";
import type { Marker } from "../art/Minimap.ts";
import type { Seen } from "./Crowd.ts";
import type { Prediction } from "./prediction.ts";

interface Inside {
  readonly sessionId: string;
  readonly self: Marker;
  readonly own: PlayerState;
  readonly people: readonly Marker[];
  readonly zombies: readonly Seen<ZombieState>[];
  /** How many are flying through the air. */
  readonly bloodDrops: number;
  readonly prediction: Prediction;
  readonly map: GameMap;
  readonly fps: number;
}

/** Lets the browser tests see what is going on. Never used in the real game. */
export function exposeToTests({ own, people, zombies, prediction, ...rest }: Inside): void {
  const deadseed = {
    ...rest,
    visible: people,
    zombies: zombies.map(({ x, y, being }) => ({
      x,
      y,
      isDead: being.condition === Condition.Dead,
      hits: being.hits,
    })),
    shots: prediction.selfNow().shots,
    health: own.health,
    dashCooldownTicks: own.dashCooldownTicks,
    drift: prediction.drift().peak,
  };
  Object.assign(window, { deadseed });
}
