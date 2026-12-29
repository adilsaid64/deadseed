import { Predict } from "@colyseus/sdk";
import {
  canSee,
  type GameMap,
  type Point,
  stepPlayer,
  tuning,
  turnTowards,
  type Viewer,
} from "@deadseed/shared";
import { MoveInput, type PlayerState } from "@deadseed/shared/messages";
import { type GameObjects, Scene } from "phaser";
import { paintGround } from "../art/ground.ts";
import { lookOf } from "../art/look.ts";
import { type Marker, Minimap } from "../art/Minimap.ts";
import { Night } from "../art/Night.ts";
import { Person } from "../art/Person.ts";
import { plantTrees } from "../art/trees.ts";
import type { MatchConnection } from "../online/connect.ts";
import { readMap } from "../online/readMap.ts";
import { Controls } from "./Controls.ts";

const Depth = { Ground: 0, People: 10, Trees: 20, Night: 30 } as const;

/** Other players are drawn this far in the past, so there is always a next place to move to. */
const OTHERS_DELAY_MS = 100;
/** How far towards the mouse the camera looks ahead. */
const LOOK_AHEAD = 0.12;
const FADE_PER_MS = 1 / 90;

export interface MatchSceneData {
  readonly room: MatchConnection;
  readonly minimap: HTMLCanvasElement;
}

/** Draws the match, and sends what the player does. The server decides what really happens. */
export class MatchScene extends Scene {
  #room!: MatchConnection;
  #map!: GameMap;
  #controls!: Controls;
  #prediction!: ReturnType<typeof startPrediction>;
  #night!: Night;
  #minimap!: Minimap;
  #trees: GameObjects.Image[] = [];
  #self!: Person;
  #coat = 0;
  #aim = 0;
  readonly #others = new Map<string, Person>();

  constructor() {
    super("match");
  }

  create({ room, minimap }: MatchSceneData): void {
    this.#room = room;
    this.#map = readMap(room.state.map);
    this.#prediction = startPrediction(room, this.#map);
    this.#controls = new Controls();

    paintGround(this, "ground", this.#map);
    this.add.image(0, 0, "ground").setOrigin(0).setDepth(Depth.Ground);
    this.#trees = plantTrees(this, this.#map).map((tree) => tree.setDepth(Depth.Trees));
    const own = room.state.players.get(room.sessionId);
    if (!own) throw new Error("You aren't in this match");
    this.#coat = own.coat;
    this.#self = this.#newPerson(room.sessionId, own.coat);
    this.#others.clear();
    this.#night = new Night(this, this.#map, Depth.Night);
    this.#minimap = new Minimap(minimap, this.#map);

    const width = this.#map.size * tuning.world.tileSize;
    this.cameras.main.setBounds(0, 0, width, width);
    this.events.once("shutdown", () => this.#controls.stop());
    this.#followSelf(1);
  }

  override update(_time: number, elapsedMs: number): void {
    this.#aimAtMouse(elapsedMs);
    this.#prediction.advance(() => this.#controls.read(this.#aim));

    const self = { ...this.#prediction.self(), aim: this.#aim, coat: this.#coat };
    this.#self.place(self.x, self.y, self.aim);
    this.#followSelf(1 - Math.exp(-elapsedMs * 0.009));
    this.#thinTreesAbove(self);
    const visible = this.#drawOthers(self, elapsedMs);
    this.#night.draw(self, this.cameras.main.worldView);
    this.#minimap.draw(self, visible);

    if (import.meta.env.DEV) {
      const { sessionId } = this.#room;
      const drift = this.#prediction.drift().peak;
      const fps = this.game.loop.actualFps;
      Object.assign(window, { deadseed: { sessionId, self, visible, drift, fps } });
    }
  }

  #newPerson(sessionId: string, coat: number): Person {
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

  /** The server sends people slightly before they come into view. Don't show them until they do. */
  #drawOthers(self: Viewer, elapsedMs: number): Marker[] {
    const { players } = this.#room.state;
    for (const [sessionId, person] of this.#others) {
      if (players.has(sessionId)) continue;
      person.destroy();
      this.#others.delete(sessionId);
    }

    const visible: Marker[] = [];
    for (const [sessionId, player] of players) {
      if (sessionId === this.#room.sessionId) continue;
      let person = this.#others.get(sessionId);
      if (!person) {
        person = this.#newPerson(sessionId, player.coat);
        person.opacity = 0;
        this.#others.set(sessionId, person);
      }
      const { x, y, aim } = this.#prediction.other(player);
      person.place(x, y, aim);
      const isVisible = canSee(self, { x, y }, this.#map);
      if (isVisible) visible.push({ x, y, coat: player.coat });
      const fade = elapsedMs * FADE_PER_MS * (isVisible ? 1 : -1);
      person.opacity = Math.max(0, Math.min(1, person.opacity + fade));
    }
    return visible;
  }

  #thinTreesAbove(self: Point): void {
    for (const tree of this.#trees) {
      tree.setAlpha(Math.hypot(tree.x - self.x, tree.y - self.y) < 46 ? 0.6 : 1);
    }
  }

  #followSelf(share: number): void {
    const camera = this.cameras.main;
    const { width, height } = this.scale;
    camera.setZoom(Math.max(0.62, Math.min(1.7, Math.sqrt(width * height) / 800)));
    const { x, y } = this.#prediction.self();
    const lookX = ((this.#controls.mouse.x - width / 2) / camera.zoom) * LOOK_AHEAD;
    const lookY = ((this.#controls.mouse.y - height / 2) / camera.zoom) * LOOK_AHEAD;
    camera.centerOn(
      camera.midPoint.x + (x + lookX - camera.midPoint.x) * share,
      camera.midPoint.y + (y + lookY - camera.midPoint.y) * share,
    );
  }
}

/** Moves you straight away by running the server's own rules, and smooths everyone else. */
function startPrediction(room: MatchConnection, map: GameMap) {
  const own = room.state.players.get(room.sessionId);
  if (!own) throw new Error("You aren't in this match");
  const predict = Predict.get(room, { mode: "lerp", delay: OTHERS_DELAY_MS });
  predict.attachAll("players", { mode: "lerp", fields: ["x", "y"] });
  predict.attachAll("players", { mode: "lerp", fields: ["aim"], angle: true });
  const input = room.input({ type: MoveInput });
  const self = predict.reconciler(own, {
    input,
    step: (_context, body, command) => stepPlayer(body, command, map),
    warnOnDivergence: 1,
  });

  return {
    advance(read: () => ReturnType<Controls["read"]>): void {
      for (let due = predict.tick(performance.now()); due > 0; due--) {
        Object.assign(input.data, read());
        input.send();
      }
    },
    self: (): Point => ({ x: self.value("x"), y: self.value("y") }),
    other: (player: PlayerState): Viewer => ({
      x: predict.value(player, "x"),
      y: predict.value(player, "y"),
      aim: predict.value(player, "aim"),
    }),
    drift: () => self.drift,
  };
}
