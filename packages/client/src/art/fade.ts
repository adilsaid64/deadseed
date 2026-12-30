const FADE_PER_MS = 1 / 90;

/** The next opacity for something that shows while it is in view, and is hidden while it isn't. */
export function faded(opacity: number, isInView: boolean, elapsedMs: number): number {
  const change = elapsedMs * FADE_PER_MS * (isInView ? 1 : -1);
  return Math.max(0, Math.min(1, opacity + change));
}
