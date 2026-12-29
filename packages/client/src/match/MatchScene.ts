import { type GameMap, type Point, stanceAt, tuning, turnTowards } from "@deadseed/shared";
import type { PlayerState } from "@deadseed/shared/messages";
import { type GameObjects, Scene } from "phaser";
import { Minimap } from "../art/Minimap.ts";
import { Night } from "../art/Night.ts";
import { lookOf } from "../art/people/look.ts";
import { Person } from "../art/people/Person.ts";
import { paintGround } from "../art/world/ground.ts";
import { plantTrees } from "../art/world/trees.ts";
import type { MatchConnection } from "../online/connect.ts";
import { readMap } from "../online/readMap.ts";
import { Controls } from "./Controls.ts";
import { FollowCamera } from "./FollowCamera.ts";
import { OtherPeople } from "./OtherPeople.ts";
import { type Prediction, startPrediction } from "./prediction.ts";

const Depth = { Ground: 0, People: 10, Trees: 20, Night: 30 } as const;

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
  #others!: OtherPeople;
  /** What the server says about you. */
  #own!: PlayerState;
  #self!: Person;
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
    this.#others = new OtherPeople({
      room,
      map: this.#map,
      prediction: this.#prediction,
      newPerson: (sessionId, player) => this.#newPerson(sessionId, player),
    });
    this.#night = new Night(this, this.#map, Depth.Night);
    this.#minimap = new Minimap(minimap, this.#map);

    const width = this.#map.size * tuning.world.tileSize;
    this.#camera = new FollowCamera(this.cameras.main, width);
    this.#camera.jumpTo(this.#prediction.self(), this.#controls.mouse);
    this.events.once("shutdown", () => this.#controls.stop());
  }

  override update(_time: number, elapsedMs: number): void {
    this.#aimAtMouse(elapsedMs);
    this.#prediction.advance(() => this.#controls.read(this.#aim));

    const position = this.#prediction.self();
    const stance = stanceAt(this.#map, position);
    const self = { ...position, aim: this.#aim, coat: this.#own.coat, stance };
    this.#self.place(self, elapsedMs);
    this.#camera.follow(self, this.#controls.mouse, elapsedMs);
    this.#thinTreesAbove(self);
    const visible = this.#others.draw(self, elapsedMs);
    this.#night.draw(self, this.cameras.main.worldView, elapsedMs);
    this.#minimap.draw(self, visible);

    if (import.meta.env.DEV) {
      const { sessionId } = this.#room;
      const drift = this.#prediction.drift().peak;
      const fps = this.game.loop.actualFps;
      Object.assign(window, { deadseed: { sessionId, self, visible, drift, fps, map: this.#map } });
    }
  }

  #newPerson(sessionId: string, { coat }: PlayerState): Person {
    const look = lookOf(sessionId, coat, this.#map.artSeed);
    return new Person(this, sessionId, look, Depth.People);
  }

  /** Turns at the same limited speed as the server allows, so the torch shows the truth. */
  #aimAtMouse(elapsedMs: number): void {
    const { x, y } = this.#prediction.self();
    const mouse = this.cameras.main.getWorldPoint(this.#controls.mouse.x, this.#controls.mouse.y);
    const most = (tuning.player.turnPerSecond * elapsedMs) / 1000;
    this.#aim = turnTowards(this.#aim, Math.atan2(mouse.y - y, mouse.x - x), most);
  }

  #thinTreesAbove(self: Point): void {
    for (const tree of this.#trees) {
      tree.setAlpha(
        Math.hypot(tree.x - self.x, tree.y - self.y) < TREE_THINS_WITHIN ? THIN_TREE_OPACITY : 1,
      );
    }
  }
}
