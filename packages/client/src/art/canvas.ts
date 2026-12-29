import type { Scene, Textures } from "phaser";

/** Makes a blank texture to draw on, replacing any left over from an earlier match. */
export function newCanvas(
  scene: Scene,
  key: string,
  width: number,
  height: number,
): Textures.CanvasTexture {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) throw new Error(`Couldn't make the ${key} texture`);
  return texture;
}

export function fillOval(
  pen: CanvasRenderingContext2D,
  colour: string,
  x: number,
  y: number,
  radiusX: number,
  radiusY = radiusX,
): void {
  pen.fillStyle = colour;
  pen.beginPath();
  pen.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  pen.fill();
}

/** A lumpy round shape. The lumps come from the random numbers it is given. */
export function fillBlob(
  pen: CanvasRenderingContext2D,
  random: () => number,
  colour: string,
  x: number,
  y: number,
  radius: number,
): void {
  const corners = 9;
  pen.fillStyle = colour;
  pen.beginPath();
  for (let corner = 0; corner < corners; corner++) {
    const angle = (corner / corners) * Math.PI * 2;
    const reach = radius * (0.82 + random() * 0.3);
    pen.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  pen.closePath();
  pen.fill();
}
