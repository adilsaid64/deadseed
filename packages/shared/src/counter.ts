/**
 * Counts things that happen, such as shots, so that browsers can tell when there is a new one. Goes
 * back to 0 after 255, to fit in one byte.
 */
export function countUp(count: number): number {
  return (count + 1) % 256;
}
