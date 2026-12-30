import { type PlayerInput, type Point, tuning } from "@deadseed/shared";
import { find } from "../../page.ts";
import type { Device } from "./Device.ts";
import { Stick } from "./Stick.ts";

/** Smaller pushes than this are a resting thumb. */
const RESTING = 0.25;
/** Pushing the right stick this far shoots. Less only turns you. */
const SHOOTS_FROM = 0.85;
/** How far ahead the camera looks, as a share of the way to the edge of the screen. */
const LOOK_AHEAD = 0.35;

const { finestMove } = tuning.player;

/** The left thumb moves. The right thumb aims, and shoots when pushed all the way. */
export class TouchScreen implements Device {
  readonly #moveStick = new Stick(find("move-stick", HTMLElement));
  readonly #aimStick = new Stick(find("aim-stick", HTMLElement));
  readonly #aimBase = find("aim-stick", HTMLElement);
  readonly #dashButton = find("dash", HTMLButtonElement);
  /** Kept after letting go, so you stay facing the same way. */
  #facing: Point | undefined;
  #wantsDash = false;

  constructor(signal: AbortSignal) {
    const actions = {
      pointerdown: (event: PointerEvent) => this.#press(event),
      pointermove: (event: PointerEvent) => this.#slide(event),
      pointerup: (event: PointerEvent) => this.#release(event),
      pointercancel: (event: PointerEvent) => this.#release(event),
    };
    for (const type of Object.keys(actions) as (keyof typeof actions)[]) {
      window.addEventListener(
        type,
        (event) => {
          if (event.pointerType === "touch") actions[type](event);
        },
        { signal },
      );
    }
  }

  read(): Omit<PlayerInput, "aim"> {
    const { x, y } = this.#moveStick.push;
    const isMoving = Math.hypot(x, y) > RESTING;
    const dash = this.#wantsDash;
    this.#wantsDash = false;
    return {
      moveX: isMoving ? Math.round(x * finestMove) : 0,
      moveY: isMoving ? Math.round(y * finestMove) : 0,
      dash,
      shoot: this.#isShooting(),
    };
  }

  aimFrom(): number | undefined {
    return this.#facing && Math.atan2(this.#facing.y, this.#facing.x);
  }

  lookAhead(): Point {
    const { x, y } = this.#facing ?? { x: 0, y: 0 };
    const length = Math.hypot(x, y) || 1;
    return {
      x: (x / length) * (window.innerWidth / 2) * LOOK_AHEAD,
      y: (y / length) * (window.innerHeight / 2) * LOOK_AHEAD,
    };
  }

  letGo(): void {
    this.#moveStick.letGo();
    this.#aimStick.letGo();
    this.#show();
  }

  #press(event: PointerEvent): void {
    if (event.target === this.#dashButton) {
      this.#wantsDash = true;
      return;
    }
    const isLeft = event.clientX < window.innerWidth / 2;
    (isLeft ? this.#moveStick : this.#aimStick).press(event);
  }

  #slide(event: PointerEvent): void {
    this.#moveStick.slide(event);
    this.#aimStick.slide(event);
    this.#face();
    this.#show();
  }

  #release(event: PointerEvent): void {
    this.#moveStick.release(event);
    this.#aimStick.release(event);
    this.#face();
    this.#show();
  }

  /** You look where you are going, unless the right thumb says otherwise. */
  #face(): void {
    const pushed = [this.#aimStick, this.#moveStick].find(
      ({ push }) => Math.hypot(push.x, push.y) > RESTING,
    );
    if (pushed) this.#facing = pushed.push;
  }

  #isShooting(): boolean {
    const { x, y } = this.#aimStick.push;
    return Math.hypot(x, y) >= SHOOTS_FROM;
  }

  #show(): void {
    this.#aimBase.classList.toggle("shooting", this.#isShooting());
  }
}
