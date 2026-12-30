import type { GameMap } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { paintGround } from "../art/world/ground.ts";
import { plantTrees } from "../art/world/trees.ts";
import { Depth } from "./Depth.ts";

/** Draws everything on a map that never moves. Returns the trees. */
export function drawWorld(scene: Scene, map: GameMap): GameObjects.Image[] {
  paintGround(scene, "ground", map);
  scene.add.image(0, 0, "ground").setOrigin(0).setDepth(Depth.Ground);
  return plantTrees(scene, map).map((tree) => tree.setDepth(Depth.Trees));
}
