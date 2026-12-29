/**
 * Added to a map's art seed, to give each random detail its own pattern. No two may share a number,
 * or their patterns would line up.
 */
export const Seed = {
  GroundGrain: 0,
  TreeAcross: 1,
  TreeDown: 2,
  ShoreAcross: 3,
  ShoreDown: 4,
  GroundLight: 5,
  TreeShape: 6,
  RoadSpots: 8,
  WallShade: 9,
  GrassWide: 11,
  GrassRagged: 12,
  WorldColour: 21,
  Building: 31,
  Furnishing: 41,
  WallWear: 51,
  Rubble: 61,
  Tufts: 71,
  Flowers: 72,
  FlowerKind: 73,
  Grove: 81,
  StrayTree: 82,
  TreeLight: 83,
  TreeSize: 84,
} as const;
