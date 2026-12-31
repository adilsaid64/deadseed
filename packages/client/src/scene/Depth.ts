/** What is drawn on top of what. */
export const Depth = {
  Ground: 0,
  Waves: 1,
  Stains: 2,
  Items: 5,
  Doors: 8,
  People: 10,
  Drops: 15,
  Trees: 20,
  Night: 30,
  /** On top of the darkness, so that it glows. */
  Neon: 32,
  DoorHealth: 35,
  Gunfire: 40,
} as const;
