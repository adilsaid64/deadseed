import { type GameMap, NOBODY, type Point } from "@deadseed/shared";
import type { BaseState } from "@deadseed/shared/messages";
import { middleOfBase } from "./baseAreas.ts";
import type { Danger } from "./Dangers.ts";

/** How much nearer another base must be to point there instead, so the arrow never flickers. */
const CLEARLY_NEARER = 120;

/** Somewhere that is worth pointing out. */
export interface Destination {
  readonly building: number;
  readonly purpose: "protect" | "capture";
  readonly at: Point;
  readonly secondsLeft: number;
}

interface Situation {
  readonly map: GameMap;
  readonly you: Point;
  readonly squad: number;
  readonly bases: Iterable<Pick<BaseState, "building" | "holder">>;
  /** The building of the base that you are inside, or `NOBODY`. */
  readonly inside: number;
  readonly dangers: readonly Danger[];
  /** The building that you were last told to capture, or `NOBODY`. */
  readonly lastCapture: number;
}

/** Your bases that need you, then the nearest one to capture. Never the base you are already in. */
export function whereToGo(situation: Situation): Destination[] {
  const { map, dangers, inside } = situation;
  const destinations = dangers.flatMap(({ building, doors, secondsLeft }): Destination[] => {
    // From inside, you still need to know which door it is.
    const at = doors[0] ?? (building === inside ? undefined : middleOfBase(map, building));
    return at ? [{ building, purpose: "protect", at, secondsLeft }] : [];
  });
  const building = nearestToCapture(situation);
  if (building !== NOBODY && building !== inside) {
    const at = middleOfBase(map, building);
    destinations.push({ building, purpose: "capture", at, secondsLeft: 0 });
  }
  return destinations;
}

function nearestToCapture({ map, you, squad, bases, inside, lastCapture }: Situation): number {
  let nearest = { building: NOBODY as number, distance: Number.POSITIVE_INFINITY };
  for (const { building, holder } of bases) {
    if (holder === squad) continue;
    if (building === inside) return building;
    const { x, y } = middleOfBase(map, building);
    const headStart = building === lastCapture ? CLEARLY_NEARER : 0;
    const distance = Math.hypot(x - you.x, y - you.y) - headStart;
    if (distance < nearest.distance) nearest = { building, distance };
  }
  return nearest.building;
}
