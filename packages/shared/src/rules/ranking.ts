/** How a squad has done. */
interface Record {
  readonly points: number;
  readonly bases: number;
}

/** For sorting the best first: the most points, then the most bases. 0 is a draw. */
export function byRank(a: Record, b: Record): number {
  return b.points - a.points || b.bases - a.bases;
}
