import { Predict } from "@colyseus/sdk";
import {
  type GameMap,
  type PlayerInput,
  type Point,
  stepPlayer,
  type Viewer,
} from "@deadseed/shared";
import { MoveInput, type PlayerState } from "@deadseed/shared/messages";
import type { MatchConnection } from "../online/connect.ts";

/** Other players are drawn this far in the past, so there is always a next place to move to. */
const OTHERS_DELAY_MS = 100;

export type Prediction = ReturnType<typeof startPrediction>;

/** Moves you straight away by running the server's own rules, and smooths everyone else. */
export function startPrediction(room: MatchConnection, own: PlayerState, map: GameMap) {
  const predict = Predict.get(room, { mode: "lerp", delay: OTHERS_DELAY_MS });
  predict.attachAll("players", { mode: "lerp", fields: ["x", "y"] });
  predict.attachAll("players", { mode: "lerp", fields: ["aim"], angle: true });
  const input = room.input({ type: MoveInput });
  const self = predict.reconciler(own, {
    input,
    step: (_context, body, command) => stepPlayer(body, command, map),
    warnOnDivergence: 1,
  });

  return {
    advance(read: () => PlayerInput): void {
      for (let due = predict.tick(performance.now()); due > 0; due--) {
        Object.assign(input.data, read());
        input.send();
      }
    },
    self: (): Point => ({ x: self.value("x"), y: self.value("y") }),
    other: (player: PlayerState): Viewer => ({
      x: predict.value(player, "x"),
      y: predict.value(player, "y"),
      aim: predict.value(player, "aim"),
    }),
    drift: () => self.drift,
  };
}
