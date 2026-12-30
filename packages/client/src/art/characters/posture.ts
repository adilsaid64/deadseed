import { Condition, type GameMap, type Point, type Stance, stanceAt } from "@deadseed/shared";

/** Every way someone can be drawn. */
export type Posture = Stance | "fallen";

export function postureAt(map: GameMap, place: Point, condition: Condition): Posture {
  switch (condition) {
    case Condition.Up:
      return stanceAt(map, place);
    case Condition.Dead:
      return "fallen";
  }
}
