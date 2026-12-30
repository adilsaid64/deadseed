import { type FieldBuilder, type SchemaType, schema, t } from "@colyseus/schema";
import type { BuildingKind, Condition, Facing, FurnitureKind, Gun, ZombieKind } from "./kinds.ts";

/** Marks fields that only the player they belong to is sent. */
export const OWNER_ONLY = 1;

/** A number that can only be one of a few. */
const oneOf = <T extends number>(): FieldBuilder<T> => t.uint8() as unknown as FieldBuilder<T>;

export const MoveInput = schema(
  {
    moveX: t.int8(),
    moveY: t.int8(),
    aim: t.float64(),
    dash: t.boolean(),
    shoot: t.boolean(),
  },
  "MoveInput",
);
export type MoveInput = SchemaType<typeof MoveInput>;

/** Full-size numbers, so the browser's prediction and the server agree exactly. */
export const PlayerState = schema(
  {
    x: t.float64(),
    y: t.float64(),
    aim: t.float64(),
    /** Which coat they wear, from 0. No two people in a match share one. */
    coat: t.uint8(),
    condition: oneOf<Condition>(),
    gun: oneOf<Gun>(),
    /** A count, so browsers know when to draw a new one. */
    shots: t.uint8(),
    /** A count, so browsers know when to show them being hurt. */
    hits: t.uint8(),
    health: t.uint8().view(OWNER_ONLY),
    headingX: t.float64().view(OWNER_ONLY),
    headingY: t.float64().view(OWNER_ONLY),
    dashTicksLeft: t.uint8().view(OWNER_ONLY),
    dashCooldownTicks: t.uint8().view(OWNER_ONLY),
    shotCooldownTicks: t.uint8().view(OWNER_ONLY),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

/** Smaller numbers than a player's, because there are many more of them and nobody predicts them. */
export const ZombieState = schema(
  {
    x: t.float32(),
    y: t.float32(),
    aim: t.float32(),
    kind: oneOf<ZombieKind>(),
    /** The dead stay where they fell for a while. */
    condition: oneOf<Condition>(),
    /** A count, so browsers know when to show it being hurt. */
    hits: t.uint8(),
  },
  "ZombieState",
);
export type ZombieState = SchemaType<typeof ZombieState>;

/** Where something stands, in tiles. A world can be more than 255 across. */
const area = { x: t.uint16(), y: t.uint16(), width: t.uint8(), height: t.uint8() };

export const BuildingState = schema({ kind: oneOf<BuildingKind>(), ...area }, "BuildingState");

export const FurnitureState = schema(
  { kind: oneOf<FurnitureKind>(), facing: oneOf<Facing>(), ...area },
  "FurnitureState",
);

/** The finished map. Sent once, when someone joins. */
export const MapState = schema(
  {
    size: t.uint16(),
    artSeed: t.uint32(),
    /** One of `BIOME_IDS`, by its place in the list. */
    biome: t.uint8(),
    /** Made by `packTiles`. */
    tiles: t.string(),
    buildings: t.array(BuildingState),
    furniture: t.array(FurnitureState),
  },
  "MapState",
);
export type MapState = SchemaType<typeof MapState>;

/** Everyone is sent these, except `players` and `zombies`, which only hold what each can see. */
export const MatchState = schema(
  {
    map: t.ref(MapState),
    playerCount: t.uint8(),
    players: t.map(PlayerState).view(),
    zombies: t.map(ZombieState).view(),
  },
  "MatchState",
);
export type MatchState = SchemaType<typeof MatchState>;
