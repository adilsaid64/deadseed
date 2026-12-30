import {
  canDash,
  doorId,
  type GameMap,
  nextPickUp,
  nextRepair,
  tuning,
  turnTowards,
} from "@deadseed/shared";
import type { MatchState, PlayerState } from "@deadseed/shared/messages";
import type { Character } from "../art/characters/Character.ts";
import { postureAt } from "../art/characters/posture.ts";
import type { PlayingSelf } from "../online/self.ts";
import type { FollowCamera } from "../scene/FollowCamera.ts";
import { AmmoBar } from "./AmmoBar.ts";
import { BagBar } from "./BagBar.ts";
import { Counter } from "./Counter.ts";
import type { Seen } from "./Crowd.ts";
import type { Controls } from "./controls/Controls.ts";
import type { Fight } from "./Fight.ts";
import { HealingBar } from "./HealingBar.ts";
import { PickUpButton } from "./PickUpButton.ts";
import type { Prediction } from "./prediction.ts";
import { RepairButton } from "./RepairButton.ts";

interface Settings {
  readonly self: PlayingSelf;
  readonly map: GameMap;
  readonly prediction: Prediction;
  readonly controls: Controls;
  readonly character: Character;
  readonly groundItems: MatchState["groundItems"];
  readonly doors: MatchState["doors"];
  /** The buildings that your squad holds now. */
  readonly ownBuildings: () => ReadonlySet<number>;
}

/** Your own player: moved by your controls straight away, without waiting for the server. */
export class You {
  readonly #settings: Settings;
  readonly #bagBar = new BagBar();
  readonly #ammoBar = new AmmoBar();
  readonly #pickUpButton = new PickUpButton();
  readonly #repairButton = new RepairButton();
  readonly #healingBar = new HealingBar();
  readonly #shots: Counter;
  readonly #hits: Counter;
  #aim = 0;

  constructor(settings: Settings) {
    this.#settings = settings;
    const { shots, hits } = settings.self.player;
    this.#shots = new Counter(shots);
    this.#hits = new Counter(hits);
  }

  /** Where you are being drawn, like anyone else in view. */
  get seen(): Seen<PlayerState> {
    const { prediction, self } = this.#settings;
    const { hitRadius } = tuning.player;
    return { ...prediction.self(), aim: this.#aim, id: self.id, hitRadius, being: self.player };
  }

  /** Turns and moves you as your controls say. */
  act(camera: FollowCamera, elapsedMs: number): void {
    const { controls, prediction } = this.#settings;
    this.#turn(camera, elapsedMs);
    prediction.advance(() => controls.read(this.#aim));
  }

  draw(elapsedMs: number): void {
    const { character, controls, map, prediction } = this.#settings;
    const body = prediction.selfNow();
    const { x, y, aim } = this.seen;
    const posture = postureAt(map, { x, y }, body.condition);
    character.place({ x, y, aim, posture, holding: body.holding }, elapsedMs);
    controls.showDash(canDash(body, map));
    this.#showHands();
    this.#showRepair();
  }

  /** Any shot you have fired, and any injury, since last time. */
  drawFight(fight: Fight, inView: Parameters<Fight["showShot"]>[2]): void {
    const { character, prediction, self } = this.#settings;
    const { holding, shots } = prediction.selfNow();
    if (this.#shots.hasMoved(shots)) fight.showShot(this.seen, holding, inView);
    if (this.#hits.hasMoved(self.player.hits)) fight.showHurt("person", this.seen, character);
  }

  /** What you carry, and what you can do with it. */
  #showHands(): void {
    const { groundItems, map, prediction, self } = this.#settings;
    const body = prediction.selfNow();
    const { condition, holding } = body;
    const { bag, healingTicks } = self.player;
    this.#bagBar.show(self.player, body);
    this.#ammoBar.show(self.player, body);
    this.#healingBar.show(healingTicks, holding);
    const { x, y, aim } = this.seen;
    const next = nextPickUp(map, { bag, holding, condition, x, y, aim }, groundItems);
    this.#pickUpButton.show(next, holding);
  }

  #showRepair(): void {
    const { doors, map, ownBuildings, prediction } = this.#settings;
    const next = nextRepair(prediction.selfNow(), ownBuildings(), map.doors, doors);
    this.#repairButton.show(next === undefined ? undefined : doors.get(doorId(next))?.health);
  }

  /** Turns at the same limited speed as the server allows, so the torch shows the truth. */
  #turn(camera: FollowCamera, elapsedMs: number): void {
    const { controls, prediction } = this.#settings;
    if (!tuning.player.conditions[prediction.selfNow().condition].canAct) return;
    const wanted = controls.aimFrom(camera.onPage(prediction.self()));
    if (wanted === undefined) return;
    const most = (tuning.player.turnPerSecond * elapsedMs) / 1000;
    this.#aim = turnTowards(this.#aim, wanted, most);
  }
}
