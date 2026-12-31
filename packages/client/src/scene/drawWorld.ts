import type { GameMap } from "@deadseed/shared";
import type { GameObjects, Scene } from "phaser";
import { paintGround } from "../art/world/ground.ts";
import { Neon } from "../art/world/neon/Neon.ts";
import { SCENERY } from "../art/world/scenery.ts";
import { plantTrees } from "../art/world/trees.ts";
import { Waves } from "../art/world/Waves.ts";
import { Depth } from "./Depth.ts";

export interface World {
  readonly trees: readonly GameObjects.Image[];
  /** Moves the parts that move by themselves. */
  readonly draw: (elapsedMs: number) => void;
}

/** Draws everything that is part of a map. */
export function drawWorld(scene: Scene, map: GameMap): World {
  paintGround(scene, map).setDepth(Depth.Ground);
  const waves = new Waves(scene, map, Depth.Waves);
  const trees = plantTrees(scene, map).map((tree) => tree.setDepth(Depth.Trees));
  const neon = SCENERY[map.biome].hasNeon ? new Neon(scene, map, Depth.Neon) : undefined;
  const draw = (elapsedMs: number): void => {
    waves.draw(elapsedMs);
    neon?.draw(elapsedMs);
  };
  return { trees, draw };
}
