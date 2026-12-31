import type { BiomeId } from "@deadseed/shared";

import type { Rgb } from "./art/colour.ts";

export interface BiomeColours {
  /** Or whatever open ground is made of. */
  readonly grass: Rgb;
  /** Patches of these break up the grass. */
  readonly dryGrass: Rgb;
  readonly lushGrass: Rgb;
  readonly road: Rgb;
  /** Always clearly blue, whatever the ground is like, so that nobody mistakes it for grass. */
  readonly water: Rgb;
  readonly shore: Rgb;
  /** Dark, middle and light leaves. */
  readonly leaves: readonly [Rgb, Rgb, Rgb];
  readonly flowers: readonly Rgb[];
  /** What the water reflects. */
  readonly glints: readonly Rgb[];
}

/**
 * Every colour drawn in the game. The page's own are in styles/base.css, which has the same cream
 * (`strap` and `bone`) and near-black (`offMap`), so change those together.
 */
export const palette = {
  offMap: "#0a0f0e",
  name: { friend: "#a9c653", other: "#efe8d4", edge: "#0a0f0e" },
  night: "rgba(8, 16, 30, 0.72)",
  shadow: "rgba(10, 15, 18, 0.33)",
  ripple: "rgba(222, 240, 246, 0.8)",
  /** Where water meets the shore. Pale enough to see outside the light of a torch. */
  foam: [214, 236, 242],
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
    clinic: {
      top: [204, 210, 206],
      edge: [240, 244, 240],
      face: [142, 152, 150],
      line: [178, 60, 54],
    },
    steel: { top: [84, 94, 84], edge: [126, 138, 122], face: [50, 58, 52], line: [36, 42, 38] },
    painted: { top: [186, 146, 62], edge: [226, 188, 98], face: [112, 84, 38], line: [48, 44, 38] },
    panel: { top: [86, 104, 124], edge: [130, 150, 170], face: [54, 66, 82], line: [38, 48, 60] },
    glass: { top: [50, 60, 82], edge: [92, 112, 146], face: [26, 32, 48], line: [78, 124, 160] },
    alloy: { top: [68, 70, 82], edge: [112, 116, 130], face: [38, 40, 50], line: [24, 26, 34] },
    carbon: { top: [48, 44, 60], edge: [88, 82, 106], face: [28, 26, 38], line: [66, 58, 88] },
  },
  floors: {
    tiles: [116, 104, 90],
    planks: [112, 86, 60],
    concrete: [104, 106, 104],
    lino: [150, 162, 156],
  },
  street: {
    kerb: [142, 148, 162],
    marking: [186, 178, 142],
    metal: [36, 38, 48],
    puddle: [72, 76, 92],
    litter: [150, 150, 146],
    concrete: [138, 140, 146],
    containers: [
      [122, 58, 54],
      [46, 86, 104],
      [104, 92, 56],
      [74, 78, 92],
    ],
  },
  /**
   * Lights on buildings in a city. Each base has a colour that nothing else has. None of them light
   * up the ground, because they would show it empty when somebody out of sight is standing there.
   */
  neon: {
    hospital: [255, 74, 82],
    armoury: [104, 255, 122],
    garage: [255, 186, 62],
    radio: [70, 176, 255],
    others: [
      [255, 60, 164],
      [168, 96, 255],
      [44, 236, 220],
    ],
    /** Along the edges of the canal. */
    water: [48, 120, 255],
    core: [255, 255, 255],
    board: [14, 14, 24],
  },
  /** Hung on the outside of a building, to show what it is. */
  signs: {
    board: [236, 232, 218],
    dark: [40, 44, 48],
    hospital: [204, 44, 40],
    armoury: [92, 122, 62],
    garage: [232, 170, 48],
    radio: [70, 130, 190],
  },
  furniture: {
    wood: [134, 98, 64],
    darkWood: [92, 66, 46],
    metal: [112, 122, 128],
    darkMetal: [58, 64, 70],
    armyGreen: [84, 98, 66],
    linen: [214, 214, 202],
    cardboard: [170, 134, 88],
    rubber: [38, 38, 42],
    leaf: [56, 98, 66],
    glass: [70, 96, 112],
    screen: [96, 206, 142],
    lamp: [255, 226, 150],
    warning: [232, 60, 44],
    cloth: [
      [70, 118, 130],
      [126, 70, 62],
      [98, 108, 70],
      [96, 82, 116],
    ],
    paint: [
      [148, 58, 48],
      [62, 92, 124],
      [152, 148, 138],
      [80, 104, 78],
    ],
    goods: [
      [184, 92, 62],
      [208, 178, 92],
      [92, 134, 118],
      [150, 156, 160],
    ],
  },
  rug: [
    [120, 58, 50],
    [58, 82, 96],
    [96, 90, 52],
  ],
  wallOnMinimap: "#e0cbb4",
  door: {
    top: [92, 98, 104],
    edge: [138, 146, 152],
    face: [54, 58, 64],
    line: [36, 40, 46],
    /** Lit on the doors that open for you, and on those that don't. */
    unlocked: [150, 214, 92],
    locked: [226, 66, 48],
  },
  doorHealth: { full: 0xefe8d4, empty: 0x0b110f },
  floorOnMinimap: [116, 104, 90],
  furnitureOnMinimap: [138, 118, 94],
  items: {
    edge: [24, 27, 31],
    metal: [128, 138, 146],
    grip: [66, 58, 54],
    wood: [152, 98, 56],
    army: [104, 122, 78],
    medkit: [236, 232, 218],
    cross: [204, 44, 40],
    brass: [222, 178, 74],
    shell: [206, 54, 44],
    lightBox: [74, 112, 148],
  },
  person: {
    boots: "#2b2f3a",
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
    wound: [104, 40, 36],
    walker: {
      eyes: "#f4e26a",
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
    /** Pale, bloody and red-eyed, so you can tell which ones to shoot first. */
    runner: {
      eyes: "#ff5a3c",
      skin: [
        [196, 186, 176],
        [182, 168, 164],
        [204, 196, 180],
      ],
      clothes: [
        [78, 48, 46],
        [70, 58, 60],
        [88, 62, 50],
      ],
    },
    /** Bloated and grey, bursting out of its clothes. */
    brute: {
      eyes: "#ffb02e",
      skin: [
        [122, 132, 126],
        [134, 126, 118],
        [108, 124, 112],
      ],
      clothes: [
        [58, 52, 50],
        [50, 56, 62],
        [66, 54, 42],
      ],
    },
  },
  title: { bone: [239, 232, 212], blood: [196, 44, 34], leaf: [140, 178, 74] },
  icon: { ground: [16, 26, 24], glow: [74, 112, 72], withered: [186, 134, 62] },
  /** Whoever you are, your own squad is always in the first of these. */
  squads: {
    /** For bases that nobody holds. */
    nobody: [214, 206, 184],
    /** For zombies that are taking one. */
    horde: [196, 52, 46],
    yours: [140, 180, 66],
    others: [
      [232, 128, 46],
      [84, 146, 232],
      [196, 104, 208],
    ],
  },
  minimap: {
    door: "#d8a94a",
    alarm: "#ff644b",
    selfOutline: "#ffffff",
    otherOutline: "#000000",
  },
} as const;

export const biomeColours: Readonly<Record<BiomeId, BiomeColours>> = {
  town: {
    grass: [78, 104, 62],
    dryGrass: [112, 112, 66],
    lushGrass: [58, 92, 56],
    road: [126, 112, 86],
    water: [34, 94, 138],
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
    glints: [[206, 236, 248]],
  },
  frozen: {
    grass: [158, 176, 180],
    dryGrass: [178, 188, 186],
    lushGrass: [132, 158, 166],
    road: [118, 122, 124],
    water: [48, 112, 160],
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
    glints: [[206, 236, 248]],
  },
  dust: {
    grass: [164, 122, 74],
    dryGrass: [182, 142, 92],
    lushGrass: [138, 116, 70],
    road: [118, 88, 62],
    water: [36, 104, 142],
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
    glints: [[206, 236, 248]],
  },
  marsh: {
    grass: [74, 88, 68],
    dryGrass: [92, 92, 62],
    lushGrass: [56, 78, 60],
    road: [104, 92, 70],
    water: [36, 84, 120],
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
    glints: [[206, 236, 248]],
  },
  /** Dark and dull, so that people and the neon are the only bright things. */
  city: {
    grass: [92, 96, 110],
    dryGrass: [102, 104, 116],
    lushGrass: [80, 86, 102],
    road: [52, 55, 68],
    water: [24, 88, 158],
    shore: [112, 116, 130],
    leaves: [
      [40, 44, 54],
      [70, 78, 92],
      [126, 138, 154],
    ],
    flowers: [
      [255, 72, 160],
      [64, 214, 244],
      [255, 184, 70],
    ],
    glints: [
      [255, 96, 176],
      [84, 226, 255],
      [176, 122, 255],
      [206, 236, 248],
    ],
  },
};
