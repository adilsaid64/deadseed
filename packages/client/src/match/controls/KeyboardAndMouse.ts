import type { Point } from "@deadseed/shared";
import type { Actions, Device } from "./Device.ts";
import type { Hands } from "./Hands.ts";

const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];
const UP = ["KeyW", "ArrowUp"];
const DOWN = ["KeyS", "ArrowDown"];
const REPAIR = "KeyR";

/** How far towards the mouse the camera looks. */
const LOOK_AHEAD = 0.12;

export class KeyboardAndMouse implements Device {
  /** Where the mouse is on the page. Browsers don't say until it moves. */
  #mouse: Point | undefined;
  readonly #held = new Set<string>();
  #wantsDash = false;
  #isTriggerHeld = false;
  #wantsToUse = false;
  readonly #hands: Hands;

  constructor(signal: AbortSignal, hands: Hands) {
    this.#hands = hands;
    window.addEventListener("keydown", (event) => this.#press(event), { signal });
    window.addEventListener("keyup", (event) => this.#held.delete(event.code), { signal });
    window.addEventListener("pointerdown", (event) => this.#pullTrigger(event), { signal });
    window.addEventListener("wheel", (event) => this.#scroll(event), { signal, passive: true });
    window.addEventListener("pointermove", (event) => this.#moveMouse(event), { signal });
    for (const ending of ["pointerup", "pointercancel"] as const) {
      window.addEventListener(ending, (event) => this.#releaseTrigger(event), { signal });
    }
  }

  read(): Actions {
    const dash = this.#wantsDash;
    const use = this.#wantsToUse || this.#isTriggerHeld;
    this.#wantsDash = false;
    this.#wantsToUse = false;
    return {
      moveX: this.#direction(LEFT, RIGHT),
      moveY: this.#direction(UP, DOWN),
      dash,
      use,
      repair: this.#held.has(REPAIR),
    };
  }

  aimFrom(self: Point): number | undefined {
    if (!this.#mouse) return undefined;
    return Math.atan2(this.#mouse.y - self.y, this.#mouse.x - self.x);
  }

  lookAhead(): Point {
    if (!this.#mouse) return { x: 0, y: 0 };
    return {
      x: (this.#mouse.x - window.innerWidth / 2) * LOOK_AHEAD,
      y: (this.#mouse.y - window.innerHeight / 2) * LOOK_AHEAD,
    };
  }

  letGo(): void {
    this.#held.clear();
    this.#isTriggerHeld = false;
    this.#wantsDash = false;
    this.#wantsToUse = false;
  }

  #press(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey) return;
    if (event.code === "Space" || event.code.startsWith("Arrow")) event.preventDefault();
    if (event.code === "Space" && !event.repeat) this.#wantsDash = true;
    if (!event.repeat) this.#reachForBag(event.code);
    this.#held.add(event.code);
  }

  #reachForBag(code: string): void {
    const digit = /^Digit([1-9])$/.exec(code)?.[1];
    if (digit) this.#hands.choose(Number(digit) - 1);
    else if (code === "KeyE") this.#hands.pickUp();
    else if (code === "KeyG") this.#hands.drop();
  }

  #scroll({ deltaY }: WheelEvent): void {
    if (deltaY !== 0) this.#hands.chooseNext(deltaY > 0 ? 1 : -1);
  }

  #moveMouse({ pointerType, clientX, clientY }: PointerEvent): void {
    if (pointerType === "touch") return;
    this.#mouse = { x: clientX, y: clientY };
  }

  #pullTrigger({ pointerType, button }: PointerEvent): void {
    if (pointerType === "touch" || button !== 0) return;
    this.#isTriggerHeld = true;
    this.#wantsToUse = true;
  }

  #releaseTrigger({ pointerType }: PointerEvent): void {
    if (pointerType !== "touch") this.#isTriggerHeld = false;
  }

  #direction(back: readonly string[], forward: readonly string[]): number {
    const isHeld = (codes: readonly string[]): boolean =>
      codes.some((code) => this.#held.has(code));
    return Number(isHeld(forward)) - Number(isHeld(back));
  }
}
