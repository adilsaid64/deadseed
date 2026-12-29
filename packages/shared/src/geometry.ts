export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The shortest way round from one angle to another, from -π to π. */
export function angleBetween(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2);
  if (turn > Math.PI) return turn - Math.PI * 2;
  if (turn < -Math.PI) return turn + Math.PI * 2;
  return turn;
}

/** Turns the short way round, by no more than the most allowed. */
export function turnTowards(from: number, to: number, most: number): number {
  const turn = Math.max(-most, Math.min(most, angleBetween(from, to)));
  return angleBetween(0, from + turn);
}
