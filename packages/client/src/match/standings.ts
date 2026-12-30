import { buildingsOf } from "@deadseed/shared";
import type { MatchState } from "@deadseed/shared/messages";

/** How a squad is doing. */
export interface Standing {
  readonly squad: number;
  readonly points: number;
  readonly bases: number;
  readonly names: readonly string[];
}

/** Every squad that has played, in the order of their numbers. */
export function standingsOf({ bases, roster, squads }: MatchState): Standing[] {
  const members = [...roster.values()];
  return [...squads]
    .map(({ points }, squad) => ({
      squad,
      points,
      bases: buildingsOf(squad, bases).size,
      names: members.filter((member) => member.squad === squad).map(({ name }) => name),
    }))
    .filter(({ points, bases, names }) => points > 0 || bases > 0 || names.length > 0);
}
