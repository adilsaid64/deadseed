import {
  buildingsOf,
  buildingsOpenTo,
  doorwaysOf,
  type GameMap,
  Phase,
  type Point,
  tuning,
} from "@deadseed/shared";
import type { MemberState, PlayerState, ZombieState } from "@deadseed/shared/messages";
import { Scene } from "phaser";
import { Character } from "../art/characters/Character.ts";
import type { Label } from "../art/characters/NameTag.ts";
import { type Marker, Minimap, type Territory } from "../art/Minimap.ts";
import { Night } from "../art/Night.ts";
import { lookOf } from "../art/people/look.ts";
import { personOutfit } from "../art/people/personOutfit.ts";
import { squadColour } from "../art/squads.ts";
import { zombieOutfit } from "../art/zombies/zombieOutfit.ts";
import type { MatchConnection } from "../online/connect.ts";
import { readMap } from "../online/readMap.ts";
import { findPlayingSelf, type PlayingSelf } from "../online/self.ts";
import { Depth } from "../scene/Depth.ts";
import { drawWorld, type World } from "../scene/drawWorld.ts";
import { FollowCamera } from "../scene/FollowCamera.ts";
import { BaseNews } from "./BaseNews.ts";
import { baseAround, middleOfBase } from "./baseAreas.ts";
import { CaptureBar } from "./CaptureBar.ts";
import { Crowd, type Seen } from "./Crowd.ts";
import { Controls } from "./controls/Controls.ts";
import { Zoom } from "./controls/Zoom.ts";
import { type Danger, Dangers } from "./Dangers.ts";
import { Doors } from "./Doors.ts";
import { exposeToTests } from "./exposeToTests.ts";
import { Fight } from "./Fight.ts";
import { GroundItems } from "./GroundItems.ts";
import { type Prediction, startPrediction } from "./prediction.ts";
import { Waypoints } from "./Waypoints.ts";
import { You } from "./You.ts";

/** Trees this close to you turn see-through, so they never hide you from yourself. */
const TREE_THINS_WITHIN = 46;
const THIN_TREE_OPACITY = 0.6;

interface MatchSceneData {
  readonly room: MatchConnection;
  readonly minimap: HTMLCanvasElement;
}

/** Puts everything in the match on the screen, in order. Each part draws itself. */
export class MatchScene extends Scene {
  #room!: MatchConnection;
  #map!: GameMap;
  #self!: PlayingSelf;
  #controls!: Controls;
  #prediction!: Prediction;
  #you!: You;
  #others!: Crowd<PlayerState>;
  #zombies!: Crowd<ZombieState>;
  /** Everyone in view when the last frame was drawn, and you. */
  #inView: Seen<PlayerState | ZombieState>[] = [];
  #fight!: Fight;
  #groundItems!: GroundItems;
  #doors!: Doors;
  #dangers!: Dangers;
  #baseNews!: BaseNews;
  #captureBar!: CaptureBar;
  #waypoints!: Waypoints;
  #world!: World;
  #camera!: FollowCamera;
  #night!: Night;
  #minimap!: Minimap;

  create({ room, minimap }: MatchSceneData): void {
    const self = findPlayingSelf(room);
    if (!self) throw new Error("You aren't playing in this match");
    this.#self = self;
    this.#room = room;
    this.#map = readMap(room.state.map);
    const { squad } = self.member;
    const { squads, bases, wave, doors, groundItems } = room.state;
    this.#prediction = startPrediction({
      room,
      own: self.player,
      map: this.#map,
      openDoors: () => doorwaysOf(buildingsOpenTo(squad, bases), this.#map.doors),
    });
    this.#controls = new Controls();
    const zoom = new Zoom();
    this.events.once("destroy", () => {
      this.#controls.stop();
      zoom.stop();
    });

    this.#world = drawWorld(this, this.#map);
    this.#you = new You({
      self,
      map: this.#map,
      prediction: this.#prediction,
      controls: this.#controls,
      character: this.#newPerson(self.id),
      groundItems,
      doors,
      ownBuildings: () => buildingsOf(squad, bases),
    });
    this.#fight = new Fight(this, this.#map);
    this.#others = this.#newOthers();
    this.#zombies = this.#newZombies();
    this.#groundItems = new GroundItems(this, this.#map, groundItems);
    this.#doors = new Doors(this, { map: this.#map, squad, bases, doors });
    this.#dangers = new Dangers({ map: this.#map, squad, bases, wave, doors });
    this.#baseNews = new BaseNews({ map: this.#map, squad, squads, bases });
    this.#captureBar = new CaptureBar(this.#map, squad);
    this.#waypoints = new Waypoints({
      map: this.#map,
      squad,
      bases,
      onPage: (place) => this.#camera.onPage(place),
    });
    this.#night = new Night(this, this.#map, Depth.Night);
    this.#minimap = new Minimap(minimap, this.#map);

    const width = this.#map.size * tuning.world.tileSize;
    this.#camera = new FollowCamera(this.cameras.main, width, () => zoom.closeness);
    this.#camera.jumpTo(this.#you.seen, this.#controls.lookAhead());
  }

  override update(_time: number, elapsedMs: number): void {
    // First, because what everyone can see depends on it.
    this.#doors.draw(elapsedMs);
    this.#world.waves.draw(elapsedMs);
    if (this.#room.state.phase === Phase.Playing) this.#you.act(this.#camera, elapsedMs);
    const you = this.#you.seen;
    this.#camera.follow(you, this.#controls.lookAhead(), elapsedMs);
    this.#thinTreesAbove(you);

    this.#you.draw(elapsedMs);
    const items = this.#groundItems.draw(you, elapsedMs);
    const zombies = this.#zombies.draw(you, elapsedMs);
    const people = this.#others.draw(you, elapsedMs);
    this.#inView = [you, ...people, ...zombies];
    this.#you.drawFight(this.#fight, this.#inView);
    this.#fight.draw(elapsedMs);
    this.#night.draw(you, this.cameras.main.worldView, elapsedMs);
    const [self, others] = [this.#markerFor(you), people.map((each) => this.#markerFor(each))];
    this.#baseNews.update(elapsedMs);
    const inside = baseAround(this.#map, this.#room.state.bases, you);
    const dangers = this.#dangers.update(elapsedMs);
    this.#captureBar.draw(inside, dangers);
    this.#waypoints.draw({ you, inside, dangers });
    this.#minimap.draw({
      self,
      others,
      alarms: dangers.flatMap((danger) => this.#placesOf(danger)),
      territories: this.#territories(),
    });

    if (import.meta.env.DEV) {
      exposeToTests({
        id: you.id,
        self: { ...self, aim: you.aim },
        own: this.#self.player,
        people: others,
        zombies,
        items,
        bloodDrops: this.#fight.bloodDrops,
        prediction: this.#prediction,
        map: this.#map,
        state: this.#room.state,
        squad: this.#self.member.squad,
        zoom: this.cameras.main.zoom,
        fps: this.game.loop.actualFps,
      });
    }
  }

  #newOthers(): Crowd<PlayerState> {
    return new Crowd({
      beings: this.#room.state.players,
      map: this.#map,
      prediction: this.#prediction,
      newCharacter: (id) => this.#newPerson(id),
      hitRadius: () => tuning.player.hitRadius,
      labelFor: (id) => this.#labelFor(id),
      watches: [
        {
          count: ({ shots }) => shots,
          show: (seen) => this.#fight.showShot(seen, seen.being.holding, this.#inView),
        },
        {
          count: ({ hits }) => hits,
          show: (seen, character) => this.#fight.showHurt("person", seen, character),
        },
      ],
    });
  }

  #newZombies(): Crowd<ZombieState> {
    return new Crowd({
      beings: this.#room.state.zombies,
      map: this.#map,
      prediction: this.#prediction,
      newCharacter: (id, { kind }) =>
        new Character(this, zombieOutfit(id, kind, this.#map.artSeed), Depth.People),
      hitRadius: ({ kind }) => tuning.zombies[kind].hitRadius,
      watches: [
        {
          count: ({ hits }) => hits,
          show: (seen, character) => this.#fight.showHurt("zombie", seen, character),
        },
      ],
    });
  }

  #newPerson(id: string): Character {
    const look = lookOf(id, this.#memberAt(id).coat, this.#map.artSeed);
    return new Character(this, personOutfit(id, look), Depth.People);
  }

  #labelFor(id: string): Label {
    const { name, squad } = this.#memberAt(id);
    return { name, isFriend: squad === this.#self.member.squad };
  }

  #markerFor({ id, x, y }: Seen<PlayerState>): Marker & { readonly name: string } {
    const { coat, name } = this.#memberAt(id);
    return { x, y, coat, name };
  }

  /** Its doors that are being damaged, or else all of it. */
  #placesOf({ building, doors }: Danger): readonly Point[] {
    return doors.length > 0 ? doors : [middleOfBase(this.#map, building)];
  }

  #territories(): Territory[] {
    const { squad } = this.#self.member;
    return this.#room.state.bases.map(({ building, holder }) => ({
      building,
      colour: squadColour(holder, squad),
    }));
  }

  #memberAt(id: string): MemberState {
    const member = this.#room.state.roster.get(id);
    if (!member) throw new Error("Someone is in the world, but not in the match");
    return member;
  }

  #thinTreesAbove(self: Point): void {
    for (const tree of this.#world.trees) {
      const isAbove = Math.hypot(tree.x - self.x, tree.y - self.y) < TREE_THINS_WITHIN;
      tree.setAlpha(isAbove ? THIN_TREE_OPACITY : 1);
    }
  }
}
