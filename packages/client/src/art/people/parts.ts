import type { GameObjects, Scene } from "phaser";
import { newCanvas } from "../canvas.ts";

/** Drawn at double size, so people stay sharp when the camera is close. */
const DETAIL = 2;
const WIDTH = 72;
const MIDDLE = WIDTH / 2;

type Draw = (pen: CanvasRenderingContext2D) => void;

/** A piece that looks the same on everyone. It is drawn the first time it is needed, then reused. */
export function newSharedPart(scene: Scene, name: string, draw: Draw): GameObjects.Image {
  return newPart(scene, `everyone/${name}`, draw);
}

/** A piece of one person. Its picture is kept until `forgetParts`. */
export function newOwnPart(
  scene: Scene,
  personId: string,
  name: string,
  draw: Draw,
): GameObjects.Image {
  return newPart(scene, ownKey(personId, name), draw);
}

/** Frees the memory used by one person's pictures. */
export function forgetParts(scene: Scene, personId: string): void {
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith(ownKey(personId, ""))) scene.textures.remove(key);
  }
}

function ownKey(personId: string, name: string): string {
  return `person/${personId}/${name}`;
}

function newPart(scene: Scene, key: string, draw: Draw): GameObjects.Image {
  if (!scene.textures.exists(key)) {
    const texture = newCanvas(scene, key, WIDTH * DETAIL, WIDTH * DETAIL);
    texture.context.setTransform(DETAIL, 0, 0, DETAIL, MIDDLE * DETAIL, MIDDLE * DETAIL);
    draw(texture.context);
    texture.refresh();
  }
  return scene.add.image(0, 0, key).setScale(1 / DETAIL);
}
