import { Predict } from "@colyseus/sdk";
import {
  type Area,
  type GameMap,
  type PlayerBody,
  type PlayerInput,
  type Point,
  takeTurn,
  type Viewer,
} from "@deadseed/shared";
import { InputState, type PlayerState } from "@deadseed/shared/messages";
import type { MatchConnection } from "../online/connect.ts";

/** Other players are drawn this far in the past, so there is always a next place to move to. */
const OTHERS_DELAY_MS = 100;

/** A jump further than this is someone coming back from the dead, not walking. */
const JUMP = 200;

/** Everything the rules change. Health isn't here, because only the server ever changes it. */
const PREDICTED = [
  "x",
  "y",
  "aim",
  "headingX",
  "headingY",
  "dashTicksLeft",
  "dashCooldownTicks",
  "shotCooldownTicks",
  "slot",
  "holding",
  "shots",
  "lightFired",
  "heavyFired",
  "shellsFired",
  "condition",
] as const satisfies readonly (keyof PlayerBody)[];

export type Prediction = ReturnType<typeof startPrediction>;

interface Settings {
  readonly room: MatchConnection;
  readonly own: PlayerState;
  readonly map: GameMap;
  /** The doors that open for you now. */
  readonly openDoors: () => readonly Area[];
}

/** Moves you straight away by running the server's own rules, and smooths everyone else. */
export function startPrediction({ room, own, map, openDoors }: Settings) {
  const predict = Predict.get(room, { mode: "lerp", delay: OTHERS_DELAY_MS });
  for (const group of ["players", "zombies"] as const) {
    predict.attachAll(group, { mode: "lerp", fields: ["x", "y"], snap: JUMP });
    predict.attachAll(group, { mode: "lerp", fields: ["aim"], angle: true });
  }
  const input = room.input({ type: InputState });
  const self = predict.reconciler(own, {
    input,
    step: (_context, body, command) => {
      takeTurn(body, command, map, own, openDoors());
    },
    fields: PREDICTED,
    snap: JUMP,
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
    /** The latest, without any smoothing. */
    selfNow: (): Readonly<PlayerBody> => self.state,
    other: (being: Viewer): Viewer => ({
      x: predict.value(being, "x"),
      y: predict.value(being, "y"),
      aim: predict.value(being, "aim"),
    }),
    drift: () => self.drift,
  };
}
