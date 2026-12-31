import { type ArraySchema, type FieldBuilder, type SchemaType, schema, t } from "@colyseus/schema";
import type {
  BuildingKind,
  Condition,
  Facing,
  FurnitureKind,
  Holdable,
  Phase,
  RealItem,
  ZombieKind,
} from "./kinds.ts";

/** Why a match closed someone's connection, or never let them in. */
export const CloseReason = { Full: 4100, PlayingElsewhere: 4101, Over: 4102 } as const;

/** What browsers send from the waiting room. After that they only send `InputState`. */
export const Ask = {
  /** Sent with the number of the squad they want to be in, from 0. */
  ChangeSquad: "change-squad",
  /** Only the host can. */
  Start: "start",
  /** Sent now and then, because AWS shuts down a match that nothing is sent to. */
  KeepAwake: "keep-awake",
} as const;

/** Marks fields that only the player they belong to is sent. */
export const OWNER_ONLY = 1;

/** A number that can only be one of a few. */
const oneOf = <T extends number>(): FieldBuilder<T> => t.uint8() as unknown as FieldBuilder<T>;

/** A list of them. */
const listOf = <T extends number>(): FieldBuilder<ArraySchema<T>> =>
  t.array("uint8") as unknown as FieldBuilder<ArraySchema<T>>;

/** What a player wants to do in one tick. */
export const InputState = schema(
  {
    moveX: t.int8(),
    moveY: t.int8(),
    aim: t.float64(),
    dash: t.boolean(),
    use: t.boolean(),
    repair: t.boolean(),
    slot: t.uint8(),
    pickUp: t.boolean(),
    drop: t.boolean(),
  },
  "InputState",
);
export type InputState = SchemaType<typeof InputState>;

/** Who someone is. Everyone is told this about everyone, so nothing here may hint at where they are. */
export const MemberState = schema(
  {
    name: t.string(),
    /** Which squad they are in, from 0. */
    squad: t.uint8(),
    /** Which coat they wear, from 0. No two people in a match share one. */
    coat: t.uint8(),
    /** The connection they are playing through. It is how a browser knows which player is its own. */
    sessionId: t.string().view(OWNER_ONLY),
  },
  "MemberState",
);
export type MemberState = SchemaType<typeof MemberState>;

/** Someone out in the world. Full-size numbers, so the browser's prediction and the server agree exactly. */
export const PlayerState = schema(
  {
    x: t.float64(),
    y: t.float64(),
    aim: t.float64(),
    condition: oneOf<Condition>(),
    /** All that others are told about what you carry. */
    holding: oneOf<Holdable>(),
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
    slot: t.uint8().view(OWNER_ONLY),
    bag: listOf<Holdable>().view(OWNER_ONLY),
    lightGained: t.uint16().view(OWNER_ONLY),
    heavyGained: t.uint16().view(OWNER_ONLY),
    shellsGained: t.uint16().view(OWNER_ONLY),
    lightFired: t.uint16().view(OWNER_ONLY),
    heavyFired: t.uint16().view(OWNER_ONLY),
    shellsFired: t.uint16().view(OWNER_ONLY),
    /** How long they have been healing themselves. */
    healingTicks: t.uint8().view(OWNER_ONLY),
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

/** Something lying on the ground. */
export const GroundItemState = schema(
  {
    x: t.float32(),
    y: t.float32(),
    item: oneOf<RealItem>(),
    /** How much, for ammo. Otherwise 1. */
    count: t.uint8(),
  },
  "GroundItemState",
);
export type GroundItemState = SchemaType<typeof GroundItemState>;

/** Everything about a door that can change. Where it is comes with the map. */
export const DoorState = schema(
  {
    /** As a percentage, so nobody can work out the real numbers. 0 is broken. */
    health: t.uint8(),
    isOpen: t.boolean(),
  },
  "DoorState",
);
export type DoorState = SchemaType<typeof DoorState>;

/** Where something stands, in tiles. A world can be more than 255 across. */
const area = { x: t.uint16(), y: t.uint16(), width: t.uint8(), height: t.uint8() };

export const BuildingState = schema({ kind: oneOf<BuildingKind>(), ...area }, "BuildingState");

export const DoorwayState = schema({ building: t.uint8(), ...area }, "DoorwayState");

export const FurnitureState = schema(
  { kind: oneOf<FurnitureKind>(), facing: oneOf<Facing>(), ...area },
  "FurnitureState",
);

/** Who has a base, and who is taking it. Everyone is told, wherever they are. */
export const BaseState = schema(
  {
    /** Its place in the map's list of buildings. */
    building: t.uint8(),
    /** A squad, or `NOBODY`. */
    holder: t.int8(),
    /** Whoever has got somewhere with taking it: a squad, `HORDE` or `NOBODY`. */
    taker: t.int8(),
    /** If they are getting further right now, and not being fought off or gone. */
    isBeingTaken: t.boolean(),
    /** How far they have got, as a percentage. */
    taken: t.uint8(),
    /** How many are in there. No squad can take it until they are dead. */
    zombies: t.uint8(),
  },
  "BaseState",
);
export type BaseState = SchemaType<typeof BaseState>;

/**
 * The zombies that are about to attack a base, or are at it now. Only the squad that holds it is told,
 * so for everyone else these are missing.
 */
export const WaveState = schema(
  {
    /** Which of the map's buildings they are after, or `NOBODY` when there is no wave. */
    building: t.int16().view(),
    /** Until more of them set out. 0 once they have. */
    secondsLeft: t.uint8().view(),
  },
  "WaveState",
);
export type WaveState = SchemaType<typeof WaveState>;

export const SquadState = schema(
  {
    points: t.uint16(),
    /** A count, so browsers know when to say so. */
    wavesBeaten: t.uint8(),
  },
  "SquadState",
);
export type SquadState = SchemaType<typeof SquadState>;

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
    doors: t.array(DoorwayState),
    furniture: t.array(FurnitureState),
  },
  "MapState",
);
export type MapState = SchemaType<typeof MapState>;

/** Everyone is sent these, except the last four, which only hold what each can see. */
export const MatchState = schema(
  {
    map: t.ref(MapState),
    phase: oneOf<Phase>(),
    /** Everyone in the match, by the same ids as `players`. */
    roster: t.map(MemberState),
    /** The id of whoever can start it. */
    host: t.string(),
    secondsLeft: t.uint16(),
    /** The squad that won, or `NOBODY` until then, or if it was a draw. */
    winner: t.int8(),
    /** By their numbers. */
    squads: t.array(SquadState),
    bases: t.array(BaseState),
    wave: t.ref(WaveState),
    players: t.map(PlayerState).view(),
    zombies: t.map(ZombieState).view(),
    groundItems: t.map(GroundItemState).view(),
    /** By their `doorId`. Squads are always told about the doors of bases they hold. */
    doors: t.map(DoorState).view(),
  },
  "MatchState",
);
export type MatchState = SchemaType<typeof MatchState>;
