export { countUp } from "./counter.ts";
export { angleBetween, type Point, turnTowards } from "./geometry.ts";
export {
  AMMO,
  type Ammo,
  type BagItem,
  BuildingKind,
  Condition,
  Facing,
  FurnitureKind,
  type Holdable,
  Item,
  isAmmo,
  isLandmark,
  isSideways,
  LANDMARKS,
  type Landmark,
  Phase,
  type RealItem,
  ZombieKind,
} from "./kinds.ts";
export { createRandom, hashText, pickFrom, type Random } from "./random.ts";
export { type AmmoFired, ammoLeft, countGained } from "./rules/ammo.ts";
export { buildingsOf, buildingsOpenTo, doorwaysOf, HORDE, NOBODY } from "./rules/bases.ts";
export { distanceToArea, doorId, nextRepair, setDoor } from "./rules/doors.ts";
export { ammoFor, type Gun, type Healer, isGun, isHealer } from "./rules/items.ts";
export {
  isBlocked,
  slide,
} from "./rules/movement.ts";
export { fitInBag, nextPickUp } from "./rules/pickUp.ts";
export type { Carried, PlayerBody, PlayerInput } from "./rules/player.ts";
export { byRank } from "./rules/ranking.ts";
export { traceShots } from "./rules/shooting.ts";
export { type Stance, stanceAt } from "./rules/stance.ts";
export { canDash, takeTurn } from "./rules/turn.ts";
export { canSee, sightDistance, type Viewer } from "./rules/vision.ts";
export * as tuning from "./tuning.ts";
export { TICKS_PER_SECOND } from "./tuning.ts";
export {
  type Area,
  BIOME_IDS,
  type BiomeId,
  type Building,
  contains,
  type Doorway,
  type Furniture,
  type GameMap,
  isInBuilding,
  middleOfArea,
  middleOfTile,
  packTiles,
  unpackTiles,
} from "./world/map.ts";
export { pointNoise, smoothNoise } from "./world/noise.ts";
export {
  blocksMoving,
  blocksSight,
  isBuilt,
  Tile,
  type TileGrid,
  tileAt,
  tileAtPoint,
} from "./world/tiles.ts";
