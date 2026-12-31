import type { GameMap, Point } from "@deadseed/shared";
import type { BaseState } from "@deadseed/shared/messages";
import { middleOfBase } from "./baseAreas.ts";
import type { Danger, Need } from "./Dangers.ts";

/** How much nearer another base must be to point there instead, so the arrow never flickers. */
const CLEARLY_NEARER = 120;

/** Somewhere that is worth pointing out. */
export interface Destination {
  readonly building: number;
  readonly purpose: Need | "capture";
  readonly at: Point;
  readonly secondsLeft: number;
}

interface Situation {
  readonly map: GameMap;
  readonly you: Point;
  readonly squad: number;
  readonly bases: Iterable<Pick<BaseState, "building" | "holder">>;
  /** The building of the base that you are in. */
  readonly inside: number | undefined;
  readonly dangers: readonly Danger[];
  /** The building that you were last told to capture. */
  readonly lastCapture: number | undefined;
}

/** Your bases that need you, then the nearest one to capture. */
export function whereToGo(situation: Situation): Destination[] {
  const { map, dangers, inside } = situation;
  const destinations = dangers.flatMap(({ building, need, doors, secondsLeft }): Destination[] => {
    // From inside, all you still need to know is which door.
    const at = doors[0] ?? (building === inside ? undefined : middleOfBase(map, building));
    return at ? [{ building, purpose: need, at, secondsLeft }] : [];
  });
  const capture = nearestToCapture(situation);
  return capture ? [...destinations, capture] : destinations;
}

/** Nothing while you are in one, as that is the one to capture. */
function nearestToCapture(situation: Situation): Destination | undefined {
  const { map, you, squad, bases, inside, lastCapture } = situation;
  let nearest: Destination | undefined;
  let shortest = Number.POSITIVE_INFINITY;
  for (const { building, holder } of bases) {
    if (holder === squad) continue;
    if (building === inside) return undefined;
    const at = middleOfBase(map, building);
    const headStart = building === lastCapture ? CLEARLY_NEARER : 0;
    const distance = Math.hypot(at.x - you.x, at.y - you.y) - headStart;
    if (distance >= shortest) continue;
    shortest = distance;
    nearest = { building, purpose: "capture", at, secondsLeft: 0 };
  }
  return nearest;
}
