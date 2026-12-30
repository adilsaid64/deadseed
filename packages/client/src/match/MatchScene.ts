import {
  Condition,
  canDash,
  type GameMap,
  type Gun,
  type Point,
  traceShot,
  tuning,
  turnTowards,
  type Viewer,
} from "@deadseed/shared";
import type { PlayerState, ZombieState } from "@deadseed/shared/messages";
import { type GameObjects, Scene } from "phaser";
import { Blood, type BloodOwner } from "../art/Blood.ts";
import { Character } from "../art/characters/Character.ts";
import { postureAt } from "../art/characters/posture.ts";
import { Gunfire } from "../art/Gunfire.ts";
import { Minimap } from "../art/Minimap.ts";
import { Night } from "../art/Night.ts";
import { lookOf } from "../art/people/look.ts";
import { personOutfit } from "../art/people/personOutfit.ts";
import { paintGround } from "../art/world/ground.ts";
import { plantTrees } from "../art/world/trees.ts";
import { zombieOutfit } from "../art/zombies/zombieOutfit.ts";
import type { MatchConnection } from "../online/connect.ts";
import { readMap } from "../online/readMap.ts";
import { Counter } from "./Counter.ts";
import { Crowd, type Seen } from "./Crowd.ts";
import { Controls } from "./controls/Controls.ts";
import { exposeToTests } from "./exposeToTests.ts";
import { FollowCamera } from "./FollowCamera.ts";
import { type Prediction, startPrediction } from "./prediction.ts";

const Depth = {
  Ground: 0,
  Stains: 1,
  People: 10,
  Drops: 15,
  Trees: 20,
  Night: 30,
  Gunfire: 40,
} as const;

/** Trees this close to you turn see-through, so they never hide you from yourself. */
const TREE_THINS_WITHIN = 46;
const THIN_TREE_OPACITY = 0.6;

export interface MatchSceneData {
  readonly room: MatchConnection;
  readonly minimap: HTMLCanvasElement;
}

/** Draws the match, and sends what the player does. The server decides what really happens. */
export class MatchScene extends Scene {
  #room!: MatchConnection;
  #map!: GameMap;
  #controls!: Controls;
  #prediction!: Prediction;
  #night!: Night;
  #minimap!: Minimap;
  #trees: GameObjects.Image[] = [];
  #camera!: FollowCamera;
  #others!: Crowd<PlayerState>;
  #zombies!: Crowd<ZombieState>;
  #zombiesInView: Seen<ZombieState>[] = [];
  #gunfire!: Gunfire;
  #blood!: Blood;
  /** What the server says about you. */
  #own!: PlayerState;
  #self!: Character;
  #shots!: Counter;
  #hits!: Counter;
  #aim = 0;

  constructor() {
    super("match");
  }

  create({ room, minimap }: MatchSceneData): void {
    this.#room = room;
    this.#map = readMap(room.state.map);
    const own = room.state.players.get(room.sessionId);
    if (!own) throw new Error("You aren't in this match");
    this.#own = own;
    this.#prediction = startPrediction(room, own, this.#map);
    this.#controls = new Controls();

    paintGround(this, "ground", this.#map);
    this.add.image(0, 0, "ground").setOrigin(0).setDepth(Depth.Ground);
    this.#trees = plantTrees(this, this.#map).map((tree) => tree.setDepth(Depth.Trees));
    this.#self = this.#newPerson(room.sessionId, own);
    this.#shots = new Counter(own.shots);
    this.#hits = new Counter(own.hits);
    this.#gunfire = new Gunfire(this, Depth.Gunfire);
    const [map, prediction] = [this.#map, this.#prediction];
    this.#blood = new Blood(this, map, { stains: Depth.Stains, drops: Depth.Drops });
    this.#others = new Crowd({
      beings: room.state.players,
      map,
      prediction,
      newCharacter: (id, player) => this.#newPerson(id, player),
      watches: [
        {
          count: ({ shots }) => shots,
          show: (shooter) => this.#showShot(shooter, shooter.being.gun),
        },
        {
          count: ({ hits }) => hits,
          show: (seen, character) => this.#showHurt("person", seen, character),
        },
      ],
    });
    this.#zombies = new Crowd({
      beings: room.state.zombies,
      map,
      prediction,
      newCharacter: (id, { kind }) =>
        new Character(this, zombieOutfit(id, kind, map.artSeed), Depth.People),
      watches: [
        {
          count: ({ hits }) => hits,
          show: (seen, character) => this.#showHurt("zombie", seen, character),
        },
      ],
    });
    this.#night = new Night(this, this.#map, Depth.Night);
    this.#minimap = new Minimap(minimap, this.#map);

    const width = this.#map.size * tuning.world.tileSize;
    this.#camera = new FollowCamera(this.cameras.main, width);
    this.#camera.jumpTo(this.#prediction.self(), this.#controls.lookAhead());
    this.events.once("shutdown", () => this.#controls.stop());
  }

  override update(_time: number, elapsedMs: number): void {
    this.#turn(elapsedMs);
    this.#prediction.advance(() => this.#controls.read(this.#aim));

    const position = this.#prediction.self();
    const body = this.#prediction.selfNow();
    const { shots, gun, condition } = body;
    this.#controls.showDash(canDash(body, this.#map));
    const { sessionId } = this.#room;
    const self = { ...position, aim: this.#aim, coat: this.#own.coat, id: sessionId };
    const posture = postureAt(this.#map, position, condition);
    this.#self.place({ ...self, posture }, elapsedMs);
    this.#camera.follow(self, this.#controls.lookAhead(), elapsedMs);
    this.#thinTreesAbove(self);
    this.#zombiesInView = this.#zombies.draw(self, elapsedMs);
    const visible = this.#others
      .draw(self, elapsedMs)
      .map(({ x, y, being }) => ({ x, y, coat: being.coat }));
    if (this.#shots.hasMoved(shots)) this.#showShot(self, gun);
    if (this.#hits.hasMoved(this.#own.hits)) {
      this.#showHurt("person", { ...self, being: this.#own }, this.#self);
    }
    this.#gunfire.draw(elapsedMs);
    this.#blood.draw(elapsedMs);
    this.#night.draw(self, this.cameras.main.worldView, elapsedMs);
    this.#minimap.draw(self, visible);

    if (import.meta.env.DEV) {
      exposeToTests({
        sessionId,
        self,
        own: this.#own,
        people: visible,
        zombies: this.#zombiesInView,
        bloodDrops: this.#blood.dropsInAir,
        prediction: this.#prediction,
        map: this.#map,
        fps: this.game.loop.actualFps,
      });
    }
  }

  /** Only what it looks like. The server decides what was really hit. */
  #showShot(shooter: Viewer, gun: Gun): void {
    const targets = this.#zombiesInView
      .filter(({ being }) => being.condition === Condition.Up)
      .map(({ x, y, being }) => ({ x, y, hitRadius: tuning.zombies[being.kind].hitRadius }));
    this.#gunfire.add(shooter, traceShot(this.#map, shooter, gun, targets).distance);
  }

  #showHurt(
    owner: BloodOwner,
    { x, y, aim, being }: Seen<PlayerState | ZombieState>,
    character: Character,
  ): void {
    character.flash();
    this.#blood.spill({ x, y, aim, owner, isFatal: being.condition === Condition.Dead });
  }

  #newPerson(sessionId: string, { coat }: PlayerState): Character {
    const look = lookOf(sessionId, coat, this.#map.artSeed);
    return new Character(this, personOutfit(sessionId, look), Depth.People);
  }

  /** Turns at the same limited speed as the server allows, so the torch shows the truth. */
  #turn(elapsedMs: number): void {
    if (!tuning.player.conditions[this.#prediction.selfNow().condition].canAct) return;
    const wanted = this.#controls.aimFrom(this.#camera.onPage(this.#prediction.self()));
    if (wanted === undefined) return;
    const most = (tuning.player.turnPerSecond * elapsedMs) / 1000;
    this.#aim = turnTowards(this.#aim, wanted, most);
  }

  #thinTreesAbove(self: Point): void {
    for (const tree of this.#trees) {
      tree.setAlpha(
        Math.hypot(tree.x - self.x, tree.y - self.y) < TREE_THINS_WITHIN ? THIN_TREE_OPACITY : 1,
      );
    }
  }
}
