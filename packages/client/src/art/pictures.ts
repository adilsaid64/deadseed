import type { GameObjects, Scene } from "phaser";
import { newCanvas } from "./canvas.ts";

/** Drawn at double size, so they stay sharp when the camera is close. */
const DETAIL = 2;
const WIDTH = 72;
const MIDDLE = WIDTH / 2;

/**
 * A person's arm, an item, or anything else small. It is drawn the first time it is needed, then
 * reused.
 */
export function newPicture(
  scene: Scene,
  key: string,
  draw: (pen: CanvasRenderingContext2D) => void,
): GameObjects.Image {
  if (!scene.textures.exists(key)) {
    const texture = newCanvas(scene, key, WIDTH * DETAIL, WIDTH * DETAIL);
    texture.context.setTransform(DETAIL, 0, 0, DETAIL, MIDDLE * DETAIL, MIDDLE * DETAIL);
    draw(texture.context);
    texture.refresh();
  }
  return scene.add.image(0, 0, key).setScale(1 / DETAIL);
}

/** Frees the memory used by the pictures of one outfit. */
export function forgetPictures(scene: Scene, outfitKey: string): void {
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith(`${outfitKey}/`)) scene.textures.remove(key);
  }
}
