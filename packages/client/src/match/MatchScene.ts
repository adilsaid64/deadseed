import {
  Condition,
  canDash,
  type GameMap,
  type Item,
  isGun,
  nextPickUp,
  type PlayerBody,
  type Point,
  traceShots,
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
import { muzzleAt } from "../art/items/itemArt.ts";
import { Minimap } from "../art/Minimap.ts";
import { Night } from "../art/Night.ts";
import { lookOf } from "../art/people/look.ts";
import { personOutfit } from "../art/people/personOutfit.ts";
import { zombieOutfit } from "../art/zombies/zombieOutfit.ts";
import type { MatchConnection } from "../online/connect.ts";
import { readMap } from "../online/readMap.ts";
import { findSelf } from "../online/self.ts";
import { Depth } from "../scene/Depth.ts";
import { drawWorld } from "../scene/drawWorld.ts";
import { FollowCamera } from "../scene/FollowCamera.ts";
import { BagBar } from "./BagBar.ts";
import { Counter } from "./Counter.ts";
import { Crowd, type Seen } from "./Crowd.ts";
import { Controls } from "./controls/Controls.ts";
import { exposeToTests } from "./exposeToTests.ts";
import { GroundItems } from "./GroundItems.ts";
import { HealingBar } from "./HealingBar.ts";
import { PickUpButton } from "./PickUpButton.ts";
import { type Prediction, startPrediction } from "./prediction.ts";

/** Trees this close to you turn see-through, so they never hide you from yourself. */
const TREE_THINS_WITHIN = 46;
const THIN_TREE_OPACITY = 0.6;

interface MatchSceneData {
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
  #groundItems!: GroundItems;
  readonly #bagBar = new BagBar();
  readonly #pickUpButton = new PickUpButton();
  readonly #healingBar = new HealingBar();
  #id!: string;
  /** What the server says about you. */
  #own!: PlayerState;
  #self!: Character;
  #shots!: Counter;
  #hits!: Counter;
  #aim = 0;

  create({ room, minimap }: MatchSceneData): void {
    this.#room = room;
    this.#map = readMap(room.state.map);
    const found = findSelf(room);
    if (!found) throw new Error("You aren't in this match");
    const { id, player: own } = found;
    this.#id = id;
    this.#own = own;
    this.#prediction = startPrediction(room, own, this.#map);
    this.#controls = new Controls();

    this.#trees = drawWorld(this, this.#map);
    this.#self = this.#newPerson(id, own);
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
          show: (shooter) => this.#showShot(shooter, shooter.being.holding),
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
    this.#groundItems = new GroundItems(this, map, room.state.groundItems);
    this.#night = new Night(this, this.#map, Depth.Night);
    this.#minimap = new Minimap(minimap, this.#map);

    const width = this.#map.size * tuning.world.tileSize;
    this.#camera = new FollowCamera(this.cameras.main, width);
    this.#camera.jumpTo(this.#prediction.self(), this.#controls.lookAhead());
    this.events.once("destroy", () => this.#controls.stop());
  }

  override update(_time: number, elapsedMs: number): void {
    this.#turn(elapsedMs);
    this.#prediction.advance(() => this.#controls.read(this.#aim));

    const position = this.#prediction.self();
    const body = this.#prediction.selfNow();
    const { shots, holding, condition } = body;
    this.#controls.showDash(canDash(body, this.#map));
    const self = { ...position, aim: this.#aim, coat: this.#own.coat, id: this.#id };
    const posture = postureAt(this.#map, position, condition);
    this.#self.place({ ...self, posture, holding }, elapsedMs);
    this.#camera.follow(self, this.#controls.lookAhead(), elapsedMs);
    this.#thinTreesAbove(self);
    const items = this.#groundItems.draw(self, elapsedMs);
    this.#showHands(self, body);
    this.#zombiesInView = this.#zombies.draw(self, elapsedMs);
    const visible = this.#others
      .draw(self, elapsedMs)
      .map(({ x, y, being }) => ({ x, y, coat: being.coat, name: being.name }));
    if (this.#shots.hasMoved(shots)) this.#showShot(self, holding);
    if (this.#hits.hasMoved(this.#own.hits)) {
      this.#showHurt("person", { ...self, being: this.#own }, this.#self);
    }
    this.#gunfire.draw(elapsedMs);
    this.#blood.draw(elapsedMs);
    this.#night.draw(self, this.cameras.main.worldView, elapsedMs);
    this.#minimap.draw(self, visible);

    if (import.meta.env.DEV) {
      exposeToTests({
        id: this.#id,
        self,
        own: this.#own,
        people: visible,
        zombies: this.#zombiesInView,
        items,
        bloodDrops: this.#blood.dropsInAir,
        prediction: this.#prediction,
        map: this.#map,
        fps: this.game.loop.actualFps,
      });
    }
  }

  /** What you carry, and what you can do with it. */
  #showHands(self: Viewer, { condition, slot, holding, ammoFired }: Readonly<PlayerBody>): void {
    const { bag, ammoGained, healingTicks } = this.#own;
    const carrier = { bag, slot, holding, ammoGained, ammoFired };
    this.#bagBar.show(carrier);
    this.#healingBar.show(healingTicks, holding);
    const person = { ...carrier, condition, x: self.x, y: self.y, aim: self.aim };
    const next = nextPickUp(this.#map, person, this.#room.state.groundItems);
    this.#pickUpButton.show(next, holding);
  }

  /** Only what it looks like. The server decides what was really hit. */
  #showShot(shooter: Viewer, gun: Item): void {
    // They may have swapped it for something else already.
    if (!isGun(gun)) return;
    const targets = this.#zombiesInView
      .filter(({ being }) => being.condition === Condition.Up)
      .map(({ x, y, being }) => ({ x, y, hitRadius: tuning.zombies[being.kind].hitRadius }));
    for (const { aim, distance } of traceShots(this.#map, shooter, gun, targets)) {
      this.#gunfire.add({ x: shooter.x, y: shooter.y, aim }, distance, muzzleAt[gun]);
    }
  }

  #showHurt(
    owner: BloodOwner,
    { x, y, aim, being }: Seen<PlayerState | ZombieState>,
    character: Character,
  ): void {
    character.flash();
    this.#blood.spill({ x, y, aim, owner, isFatal: being.condition === Condition.Dead });
  }

  #newPerson(id: string, { coat }: PlayerState): Character {
    const look = lookOf(id, coat, this.#map.artSeed);
    return new Character(this, personOutfit(id, look), Depth.People);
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
