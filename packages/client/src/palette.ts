import type { BiomeId } from "@deadseed/shared";

import type { Rgb } from "./art/colour.ts";

export interface BiomeColours {
  readonly grass: Rgb;
  /** Patches of these break up the grass. */
  readonly dryGrass: Rgb;
  readonly lushGrass: Rgb;
  readonly road: Rgb;
  readonly water: Rgb;
  readonly shore: Rgb;
  /** Dark, middle and light leaves. */
  readonly leaves: readonly [Rgb, Rgb, Rgb];
  readonly flowers: readonly Rgb[];
}

/** Every colour drawn in the game. The menu's colours are in style.css. */
export const palette = {
  offMap: "#0a0f0e",
  night: "rgba(8, 16, 30, 0.72)",
  shadow: "rgba(10, 15, 18, 0.33)",
  ripple: "rgba(222, 240, 246, 0.8)",
  blood: { person: [172, 28, 24], zombie: [112, 38, 40] },
  /** Under the dead. */
  pool: "rgba(48, 22, 20, 0.55)",
  gunfire: { streak: 0xfff3c4, flash: 0xf2a33c },
  underWall: [70, 64, 58],
  stone: [128, 126, 118],
  bark: [74, 58, 46],
  reeds: [120, 128, 74],
  /** Each building is made of one of these, and has one of the floors. */
  walls: {
    brick: { top: [154, 127, 109], edge: [201, 173, 149], face: [91, 64, 56], line: [70, 47, 42] },
    timber: { top: [128, 100, 70], edge: [178, 146, 104], face: [84, 60, 40], line: [58, 40, 28] },
    stone: { top: [126, 128, 126], edge: [172, 174, 168], face: [78, 80, 82], line: [54, 56, 60] },
    plaster: {
      top: [160, 152, 132],
      edge: [206, 198, 174],
      face: [112, 100, 84],
      line: [84, 74, 62],
    },
  },
  floors: { tiles: [116, 104, 90], planks: [112, 86, 60], concrete: [104, 106, 104] },
  rug: [
    [120, 58, 50],
    [58, 82, 96],
    [96, 90, 52],
  ],
  wallOnMinimap: "#e0cbb4",
  floorOnMinimap: [116, 104, 90],
  person: {
    boots: "#2b2f3a",
    gun: "#22262b",
    gunShine: "#6a7178",
    strap: "#efe8d4",
    /** Mixed into a coat's colour for the light parts of its pattern. */
    coatLight: [255, 250, 238],
    /** One for each place in a match, all easy to name. The server decides who gets which. */
    coats: [
      [214, 62, 48],
      [236, 134, 42],
      [240, 208, 72],
      [160, 206, 62],
      [52, 158, 82],
      [40, 176, 164],
      [118, 196, 240],
      [62, 104, 214],
      [134, 84, 200],
      [240, 138, 186],
      [190, 40, 112],
      [234, 230, 220],
    ],
    skin: [
      [244, 206, 178],
      [232, 180, 142],
      [206, 150, 110],
      [168, 114, 78],
      [122, 80, 54],
      [84, 56, 42],
    ],
    hair: [
      [38, 32, 30],
      [84, 56, 38],
      [146, 98, 54],
      [206, 170, 104],
      [122, 66, 40],
      [170, 168, 164],
    ],
    /** Hats, scarves and bags. All duller than the coats, which say who someone is. */
    cloth: [
      [70, 82, 60],
      [120, 104, 76],
      [64, 62, 70],
      [150, 132, 60],
      [108, 78, 104],
      [90, 70, 50],
      [176, 168, 148],
      [52, 92, 84],
    ],
  },
  /** Clothes are all duller than any player's coat, so nobody shoots at the wrong one. */
  zombie: {
    eyes: "#f4e26a",
    wound: [104, 40, 36],
    walker: {
      skin: [
        [139, 166, 101],
        [120, 148, 104],
        [152, 160, 112],
        [128, 150, 128],
      ],
      clothes: [
        [89, 103, 122],
        [84, 78, 70],
        [104, 92, 78],
        [72, 84, 76],
        [96, 80, 84],
      ],
    },
  },
  minimap: { selfOutline: "#ffffff", otherOutline: "#000000" },
} as const;

export const biomeColours: Readonly<Record<BiomeId, BiomeColours>> = {
  town: {
    grass: [78, 104, 62],
    dryGrass: [112, 112, 66],
    lushGrass: [58, 92, 56],
    road: [126, 112, 86],
    water: [38, 82, 92],
    shore: [132, 124, 84],
    leaves: [
      [38, 65, 44],
      [53, 90, 55],
      [77, 122, 68],
    ],
    flowers: [
      [226, 214, 170],
      [214, 120, 96],
      [196, 170, 84],
    ],
  },
  frozen: {
    grass: [158, 176, 180],
    dryGrass: [178, 188, 186],
    lushGrass: [132, 158, 166],
    road: [118, 122, 124],
    water: [72, 122, 146],
    shore: [196, 210, 212],
    leaves: [
      [44, 74, 76],
      [109, 144, 148],
      [223, 236, 235],
    ],
    flowers: [
      [232, 240, 242],
      [150, 170, 200],
    ],
  },
  dust: {
    grass: [164, 122, 74],
    dryGrass: [182, 142, 92],
    lushGrass: [138, 116, 70],
    road: [118, 88, 62],
    water: [62, 102, 94],
    shore: [190, 156, 98],
    leaves: [
      [91, 60, 41],
      [138, 93, 60],
      [185, 132, 85],
    ],
    flowers: [
      [222, 190, 120],
      [190, 92, 70],
    ],
  },
  marsh: {
    grass: [74, 88, 68],
    dryGrass: [92, 92, 62],
    lushGrass: [56, 78, 60],
    road: [104, 92, 70],
    water: [44, 66, 54],
    shore: [86, 84, 56],
    leaves: [
      [42, 45, 40],
      [67, 71, 58],
      [102, 105, 75],
    ],
    flowers: [
      [176, 160, 190],
      [190, 186, 110],
    ],
  },
};
