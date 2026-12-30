import { Game, Scale, type Scene, WEBGL } from "phaser";
import { palette } from "../palette.ts";

/** Fills the page with one scene, passing it the data. Destroy the game it returns to close it. */
export function openScene<T extends object>(
  scene: new () => Scene & { create(data: T): void },
  data: T,
): Game {
  const game = new Game({
    type: WEBGL,
    parent: "game",
    backgroundColor: palette.offMap,
    scale: { mode: Scale.RESIZE, width: "100%", height: "100%" },
    // Smoothing pretends slow frames were quick ones, which made slow computers turn slowly.
    fps: { smoothStep: false },
    banner: false,
    audio: { noAudio: true },
  });
  game.scene.add("only", scene, true, data);
  return game;
}
