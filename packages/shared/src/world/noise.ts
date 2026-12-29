/** A repeatable number from 0 to 1 for a whole-number point. */
export function pointNoise(x: number, y: number, seed: number): number {
  let hash = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Noise that changes smoothly between whole-number points. */
export function smoothNoise(x: number, y: number, seed: number): number {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const across = ease(x - left);
  const down = ease(y - top);
  const a = pointNoise(left, top, seed);
  const b = pointNoise(left + 1, top, seed);
  const c = pointNoise(left, top + 1, seed);
  const d = pointNoise(left + 1, top + 1, seed);
  return a + (b - a) * across + (c - a) * down + (a - b - c + d) * across * down;
}

function ease(amount: number): number {
  return amount * amount * (3 - 2 * amount);
}
