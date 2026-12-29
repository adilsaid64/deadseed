import { type SchemaType, schema, t } from "@colyseus/schema";

/** Marks fields that only the player they belong to is sent. */
export const OWNER_ONLY = 1;

export const MoveInput = schema(
  {
    moveX: t.int8(),
    moveY: t.int8(),
    aim: t.float64(),
    dash: t.boolean(),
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
    headingX: t.float64().view(OWNER_ONLY),
    headingY: t.float64().view(OWNER_ONLY),
    dashTicksLeft: t.uint8().view(OWNER_ONLY),
    dashCooldownTicks: t.uint8().view(OWNER_ONLY),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

/** The finished map. Sent once, when someone joins. */
export const MapState = schema(
  {
    size: t.uint16(),
    artSeed: t.uint32(),
    /** One of `BIOME_IDS`, by its place in the list. */
    biome: t.uint8(),
    /** Made by `packTiles`. */
    tiles: t.string(),
  },
  "MapState",
);
export type MapState = SchemaType<typeof MapState>;

/** Everyone in the match is sent these, except `players`, which only holds who each can see. */
export const MatchState = schema(
  {
    map: t.ref(MapState),
    playerCount: t.uint8(),
    players: t.map(PlayerState).view(),
  },
  "MatchState",
);
export type MatchState = SchemaType<typeof MatchState>;
