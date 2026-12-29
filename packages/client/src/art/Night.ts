import { type GameMap, sightDistance, stanceAt, tuning, type Viewer } from "@deadseed/shared";
import type { Geom, Scene, Textures } from "phaser";
import { palette } from "../palette.ts";
import { newCanvas } from "./canvas.ts";

const { stances } = tuning.player;
/** Darkness is soft, so it is drawn small and stretched. */
const WORLD_PIXELS_PER_DOT = 4;
const RAYS = 90;
/** Light reaches a little into walls and trees, so you can see what is stopping it. */
const INTO_WALLS = 24;
const GLOW_RADIUS = 170;
/** How quickly the light changes when someone starts or stops swimming. */
const CHANGE_PER_MS = 0.012;

/** Covers the world in darkness, except what you can see. */
export class Night {
  readonly #texture: Textures.CanvasTexture;
  readonly #image: Phaser.GameObjects.Image;
  readonly #map: GameMap;
  #light: { range: number; halfAngle: number } = { ...stances.walking.sight };

  constructor(scene: Scene, map: GameMap, depth: number) {
    this.#map = map;
    this.#texture = newCanvas(scene, "night", 16, 16);
    this.#image = scene.add.image(0, 0, "night").setOrigin(0).setDepth(depth);
  }

  draw(viewer: Viewer, view: Geom.Rectangle, elapsedMs: number): void {
    this.#adjustLight(viewer, elapsedMs);
    const width = Math.ceil(view.width / WORLD_PIXELS_PER_DOT) + 2;
    const height = Math.ceil(view.height / WORLD_PIXELS_PER_DOT) + 2;
    if (this.#texture.width !== width || this.#texture.height !== height) {
      this.#texture.setSize(width, height);
      this.#image.setTexture("night").setScale(WORLD_PIXELS_PER_DOT);
    }
    const left = view.x - WORLD_PIXELS_PER_DOT;
    const top = view.y - WORLD_PIXELS_PER_DOT;
    this.#image.setPosition(left, top);

    const pen = this.#texture.context;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.globalCompositeOperation = "source-over";
    pen.clearRect(0, 0, width, height);
    pen.fillStyle = palette.night;
    pen.fillRect(0, 0, width, height);

    const scale = 1 / WORLD_PIXELS_PER_DOT;
    pen.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    pen.globalCompositeOperation = "destination-out";
    this.#cutGlow(pen, viewer);
    this.#cutBeam(pen, viewer);
    this.#texture.refresh();
  }

  #adjustLight(viewer: Viewer, elapsedMs: number): void {
    const { sight } = stances[stanceAt(this.#map, viewer)];
    const share = 1 - Math.exp(-elapsedMs * CHANGE_PER_MS);
    this.#light.range += (sight.range - this.#light.range) * share;
    this.#light.halfAngle += (sight.halfAngle - this.#light.halfAngle) * share;
  }

  #cutGlow(pen: CanvasRenderingContext2D, { x, y }: Viewer): void {
    const glow = pen.createRadialGradient(x, y, 0, x, y, GLOW_RADIUS);
    glow.addColorStop(0, "rgba(0, 0, 0, 0.8)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    pen.fillStyle = glow;
    pen.beginPath();
    pen.arc(x, y, GLOW_RADIUS, 0, Math.PI * 2);
    pen.fill();
  }

  #cutBeam(pen: CanvasRenderingContext2D, viewer: Viewer): void {
    const { x, y, aim } = viewer;
    const { range, halfAngle } = this.#light;
    const beam = pen.createRadialGradient(x, y, 20, x, y, range);
    beam.addColorStop(0, "rgba(0, 0, 0, 0.95)");
    beam.addColorStop(0.6, "rgba(0, 0, 0, 0.8)");
    beam.addColorStop(1, "rgba(0, 0, 0, 0.15)");
    pen.fillStyle = beam;
    pen.beginPath();
    pen.moveTo(x, y);
    for (let ray = 0; ray <= RAYS; ray++) {
      const angle = aim - halfAngle + (ray / RAYS) * halfAngle * 2;
      const [across, down] = [Math.cos(angle), Math.sin(angle)];
      const reach = sightDistance(this.#map, viewer, across, down, range) + INTO_WALLS;
      pen.lineTo(x + across * reach, y + down * reach);
    }
    pen.closePath();
    pen.fill();
  }
}
