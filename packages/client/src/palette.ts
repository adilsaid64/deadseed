import type { BiomeId } from "@deadseed/shared";

type Rgb = readonly [red: number, green: number, blue: number];

interface BiomeColours {
  readonly grass: Rgb;
  readonly road: Rgb;
  readonly water: Rgb;
  readonly shore: Rgb;
  /** Dark, middle and light leaves. */
  readonly leaves: readonly [string, string, string];
}

/** Every colour in the game. Drawing code takes its colours from here. */
export const palette = {
  background: "#141d1a",
  offMap: "#0a0f0e",
  light: "#efe8d4",
  danger: "#e8472f",
  good: "#a9c653",
  night: "rgba(8, 16, 30, 0.72)",
  shadow: "rgba(10, 15, 18, 0.33)",
  floor: [116, 104, 90],
  underWall: [70, 64, 58],
  wall: {
    top: "#9a7f6d",
    topDarker: "#92776a",
    edge: "#c9ad95",
    face: "#5b4038",
    mortar: "#462f2a",
    onMinimap: "#e0cbb4",
  },
  person: {
    skin: "#e8b48e",
    hat: "#3d5a72",
    hatBrim: "#2c4457",
    boots: "#2b2f3a",
    bag: "#5a4632",
    gun: "#22262b",
    gunShine: "#6a7178",
    strap: "#efe8d4",
    ownCoat: "#d9542f",
    ownSleeves: "#c2462a",
    otherCoat: "#4f86b8",
    otherSleeves: "#3f6f9b",
  },
  minimap: { self: "#8ff0ff", selfOutline: "#000000", other: "#6fb0e6" },
} as const;

export const biomeColours: Readonly<Record<BiomeId, BiomeColours>> = {
  town: {
    grass: [78, 104, 62],
    road: [126, 112, 86],
    water: [38, 82, 92],
    shore: [132, 124, 84],
    leaves: ["#26412c", "#355a37", "#4d7a44"],
  },
  frozen: {
    grass: [158, 176, 180],
    road: [118, 122, 124],
    water: [72, 122, 146],
    shore: [196, 210, 212],
    leaves: ["#2c4a4c", "#6d9094", "#dfeceb"],
  },
  dust: {
    grass: [164, 122, 74],
    road: [118, 88, 62],
    water: [62, 102, 94],
    shore: [190, 156, 98],
    leaves: ["#5b3c29", "#8a5d3c", "#b98455"],
  },
  marsh: {
    grass: [74, 88, 68],
    road: [104, 92, 70],
    water: [44, 66, 54],
    shore: [86, 84, 56],
    leaves: ["#2a2d28", "#43473a", "#66694b"],
  },
};
