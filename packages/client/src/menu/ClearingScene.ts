import {
  canSee,
  createRandom,
  type GameMap,
  Item,
  type Point,
  tuning,
  turnTowards,
  ZombieKind,
} from "@deadseed/shared";
import { Scene } from "phaser";
import { Character } from "../art/characters/Character.ts";
import { Night } from "../art/Night.ts";
import { lookOf } from "../art/people/look.ts";
import { personOutfit } from "../art/people/personOutfit.ts";
import type { Waves } from "../art/world/Waves.ts";
import { zombieOutfit } from "../art/zombies/zombieOutfit.ts";
import { prefersStillness } from "../page.ts";
import { palette } from "../palette.ts";
import { Depth } from "../scene/Depth.ts";
import { drawWorld } from "../scene/drawWorld.ts";
import { FollowCamera } from "../scene/FollowCamera.ts";
import { CLEARING_MIDDLE, growClearing } from "./clearing.ts";
import { Lurker } from "./Lurker.ts";

const LURKERS = 9;
/** Where the torch points until there is a mouse to follow, and how it sweeps from side to side. */
const SWEEP = { middle: 0.1, reach: 1.1, msPerRadian: 3200 };

interface ClearingSceneData {
  readonly seed: number;
  /** The survivor stands in the middle of this part of the page. */
  readonly stage: HTMLElement;
}

/** What is behind the menu: someone alone in the dark. Their torch follows the mouse. */
export class ClearingScene extends Scene {
  #map!: GameMap;
  #stage!: HTMLElement;
  readonly #isStill = prefersStillness();
  #camera!: FollowCamera;
  #night!: Night;
  #waves!: Waves;
  #survivor!: Character;
  #lurkers: { readonly lurker: Lurker; readonly character: Character }[] = [];
  #mouse: Point | undefined;
  #aim = SWEEP.middle;
  #sweptMs = 0;

  create({ seed, stage }: ClearingSceneData): void {
    this.#map = growClearing(seed);
    this.#stage = stage;
    this.#waves = drawWorld(this, this.#map).waves;

    const random = createRandom(seed);
    const coat = Math.floor(random() * palette.person.coats.length);
    const outfit = personOutfit("survivor", lookOf("survivor", coat, seed));
    this.#survivor = new Character(this, outfit, Depth.People);
    this.#lurkers = Array.from({ length: LURKERS }, (_, index) => {
      const angle = (index / LURKERS) * Math.PI * 2;
      const lurker = new Lurker(this.#map, CLEARING_MIDDLE, angle, random);
      const look = zombieOutfit(String(index), ZombieKind.Walker, seed);
      const character = new Character(this, look, Depth.People);
      character.hide();
      return { lurker, character };
    });
    this.#night = new Night(this, this.#map, Depth.Night);
    this.#camera = new FollowCamera(this.cameras.main, this.#map.size * tuning.world.tileSize);

    const listening = new AbortController();
    window.addEventListener("pointermove", (event) => this.#followMouse(event), {
      signal: listening.signal,
    });
    this.events.once("destroy", () => listening.abort());
  }

  override update(_time: number, elapsedMs: number): void {
    this.#camera.jumpTo(CLEARING_MIDDLE, this.#fromStageToMiddle());
    this.#turn(elapsedMs);
    const survivor = { ...CLEARING_MIDDLE, aim: this.#aim };
    this.#survivor.place({ ...survivor, posture: "walking", holding: Item.Pistol }, elapsedMs);
    for (const { lurker, character } of this.#lurkers) {
      const isLit = canSee(survivor, lurker.place, this.#map);
      if (!this.#isStill) lurker.move(isLit, elapsedMs);
      character.place({ ...lurker.place, posture: "walking" }, elapsedMs);
      character.fade(isLit, elapsedMs);
    }
    this.#waves.draw(elapsedMs);
    this.#night.draw(survivor, this.cameras.main.worldView, elapsedMs);
  }

  #followMouse({ pointerType, clientX, clientY }: PointerEvent): void {
    if (pointerType === "mouse") this.#mouse = { x: clientX, y: clientY };
  }

  #turn(elapsedMs: number): void {
    const most = (tuning.player.turnPerSecond * elapsedMs) / 1000;
    this.#aim = turnTowards(this.#aim, this.#wantedAim(elapsedMs), most);
  }

  #wantedAim(elapsedMs: number): number {
    if (this.#mouse) {
      const { x, y } = this.#camera.onPage(CLEARING_MIDDLE);
      return Math.atan2(this.#mouse.y - y, this.#mouse.x - x);
    }
    if (!this.#isStill) this.#sweptMs += elapsedMs;
    return SWEEP.middle + Math.sin(this.#sweptMs / SWEEP.msPerRadian) * SWEEP.reach;
  }

  /** How far the middle of the page is from the middle of the stage. */
  #fromStageToMiddle(): Point {
    const { left, top, width, height } = this.#stage.getBoundingClientRect();
    return {
      x: this.scale.width / 2 - (left + width / 2),
      y: this.scale.height / 2 - (top + height / 2),
    };
  }
}
