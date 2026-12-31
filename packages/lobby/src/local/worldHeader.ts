/**
 * Splits the lobby on your own machine into separate worlds, whose players never meet. Browser tests
 * each use their own, or Play would put them all in the same match.
 */
export const WORLD_HEADER = "x-local-world";
