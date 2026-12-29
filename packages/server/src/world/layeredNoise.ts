import { smoothNoise } from "@deadseed/shared";

/** Large, medium and small noise added together, for natural-looking lakes and woods. */
export function layeredNoise(x: number, y: number, seed: number): number {
  return (
    smoothNoise(x, y, seed) * 0.6 +
    smoothNoise(x * 2, y * 2, seed + 7) * 0.28 +
    smoothNoise(x * 4, y * 4, seed + 13) * 0.12
  );
}
