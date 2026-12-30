import { NOBODY } from "@deadseed/shared";
import { squadName } from "./names.ts";
import type { Standing } from "./standings.ts";

interface Ending {
  readonly winner: number;
  readonly yourSquad: number;
  readonly standings: readonly Standing[];
  /** 0 unless someone took every base first. */
  readonly secondsLeft: number;
}

interface Outcome {
  readonly title: string;
  readonly reason: string;
}

/** How a match ended, in words, for someone in one of its squads. */
export function outcomeOf({ winner, yourSquad, standings, secondsLeft }: Ending): Outcome {
  const isYou = winner === yourSquad;
  const title = isYou ? "Your squad won!" : `${squadName(winner)} won`;
  // Even if everyone they beat has left since.
  if (secondsLeft > 0) return { title, reason: `Now ${isYou ? "you" : "they"} hold every base.` };
  if (standings.length === 1) {
    return { title: "Time's up", reason: "There were no other squads to beat." };
  }
  if (winner === NOBODY) return { title: "It's a draw", reason: "Time ran out with nobody ahead." };
  return { title, reason: `Time ran out, and ${isYou ? "you" : "they"} were ahead.` };
}
