import type { GameMap } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { paintGround } from "../art/world/ground.ts";
import { plantTrees } from "../art/world/trees.ts";
import { Waves } from "../art/world/Waves.ts";
import { Depth } from "./Depth.ts";

export interface World {
  readonly trees: readonly GameObjects.Image[];
  /** The only part that moves by itself. */
  readonly waves: Waves;
}

/** Draws everything that is part of a map. */
export function drawWorld(scene: Scene, map: GameMap): World {
  paintGround(scene, map).setDepth(Depth.Ground);
  const waves = new Waves(scene, map, Depth.Waves);
  const trees = plantTrees(scene, map).map((tree) => tree.setDepth(Depth.Trees));
  return { trees, waves };
}
