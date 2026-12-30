import { type Point, tuning } from "@deadseed/shared";
import { find } from "../../page.ts";
import { BAG_SLOT } from "../BagBar.ts";
import type { Actions, Device } from "./Device.ts";
import type { Hands } from "./Hands.ts";
import { Stick } from "./Stick.ts";

/** How far ahead the camera looks, as a share of the way to the edge of the screen. */
const LOOK_AHEAD = 0.35;
/** Holding a place in the bag for this long drops what is in it. */
const HOLD_TO_DROP_MS = 550;

const { finestMove } = tuning.player;

/** The left thumb moves. The right thumb aims, and shoots when pushed all the way. */
export class TouchScreen implements Device {
  readonly #moveStick = new Stick(find("move-stick", HTMLElement));
  readonly #aimStick = new Stick(find("aim-stick", HTMLElement));
  readonly #dashButton = find("dash", HTMLButtonElement);
  readonly #pickUpButton = find("pick-up", HTMLButtonElement);
  readonly #repairButton = find("repair", HTMLButtonElement);
  readonly #hands: Hands;
  /** Kept after letting go, so you stay facing the same way. */
  #facing: number | undefined;
  #wantsDash = false;
  /** The finger holding the repair button. */
  #repairing: number | undefined;
  /** The finger holding a place in the bag, which drops what is in it after a while. */
  #holding: { readonly finger: number; readonly timer: number } | undefined;

  constructor(signal: AbortSignal, hands: Hands) {
    this.#hands = hands;
    const onTouch = (
      type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
      act: (event: PointerEvent) => void,
    ): void => {
      const listener = (event: PointerEvent): void => {
        if (event.pointerType === "touch") act(event);
      };
      window.addEventListener(type, listener, { signal });
    };
    onTouch("pointerdown", (event) => this.#press(event));
    onTouch("pointermove", (event) => this.#slide(event));
    onTouch("pointerup", (event) => this.#release(event));
    onTouch("pointercancel", (event) => this.#release(event));
  }

  read(): Actions {
    const { angle } = this.#moveStick;
    const dash = this.#wantsDash;
    this.#wantsDash = false;
    return {
      moveX: angle === undefined ? 0 : Math.round(Math.cos(angle) * finestMove),
      moveY: angle === undefined ? 0 : Math.round(Math.sin(angle) * finestMove),
      dash,
      use: this.#aimStick.isFull,
      repair: this.#repairing !== undefined,
    };
  }

  aimFrom(): number | undefined {
    return this.#facing;
  }

  lookAhead(): Point {
    if (this.#facing === undefined) return { x: 0, y: 0 };
    return {
      x: Math.cos(this.#facing) * (window.innerWidth / 2) * LOOK_AHEAD,
      y: Math.sin(this.#facing) * (window.innerHeight / 2) * LOOK_AHEAD,
    };
  }

  letGo(): void {
    this.#moveStick.letGo();
    this.#aimStick.letGo();
    this.#wantsDash = false;
    this.#repairing = undefined;
    this.#stopHolding();
  }

  /** Dims the button while pressing it would do nothing. */
  showDash(isReady: boolean): void {
    this.#dashButton.ariaDisabled = String(!isReady);
  }

  #press(event: PointerEvent): void {
    if (event.target === this.#dashButton) {
      this.#wantsDash = true;
      return;
    }
    if (event.target instanceof Node && this.#repairButton.contains(event.target)) {
      this.#repairing = event.pointerId;
      return;
    }
    if (event.target instanceof Element && this.#touchBag(event.target, event.pointerId)) return;
    const isLeft = event.clientX < window.innerWidth / 2;
    (isLeft ? this.#moveStick : this.#aimStick).press(event);
  }

  /** Returns whether that is what they touched. */
  #touchBag(target: Element, finger: number): boolean {
    if (this.#pickUpButton.contains(target)) {
      this.#hands.pickUp();
      return true;
    }
    const slot = target.closest<HTMLElement>(`[${BAG_SLOT}]`)?.getAttribute(BAG_SLOT);
    if (!slot) return false;
    this.#hands.choose(Number(slot));
    this.#stopHolding();
    const timer = window.setTimeout(() => this.#hands.drop(), HOLD_TO_DROP_MS);
    this.#holding = { finger, timer };
    return true;
  }

  #stopHolding(): void {
    window.clearTimeout(this.#holding?.timer);
    this.#holding = undefined;
  }

  #slide(event: PointerEvent): void {
    this.#moveStick.slide(event);
    this.#aimStick.slide(event);
    this.#face();
  }

  #release(event: PointerEvent): void {
    if (event.pointerId === this.#holding?.finger) this.#stopHolding();
    if (event.pointerId === this.#repairing) this.#repairing = undefined;
    this.#moveStick.release(event);
    this.#aimStick.release(event);
    this.#face();
  }

  /** You look where you are going, unless the right thumb says otherwise. */
  #face(): void {
    this.#facing = this.#aimStick.angle ?? this.#moveStick.angle ?? this.#facing;
  }
}
