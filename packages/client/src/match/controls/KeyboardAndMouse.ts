import type { PlayerInput, Point } from "@deadseed/shared";
import type { Device } from "./Device.ts";

const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];
const UP = ["KeyW", "ArrowUp"];
const DOWN = ["KeyS", "ArrowDown"];

/** How far towards the mouse the camera looks. */
const LOOK_AHEAD = 0.12;

export class KeyboardAndMouse implements Device {
  /** Where the mouse is on the page. */
  #mouse: Point = { x: window.innerWidth / 2 + 80, y: window.innerHeight / 2 };
  readonly #held = new Set<string>();
  #wantsDash = false;
  #isTriggerHeld = false;
  #wantsShot = false;

  constructor(signal: AbortSignal) {
    window.addEventListener("keydown", (event) => this.#press(event), { signal });
    window.addEventListener("keyup", (event) => this.#held.delete(event.code), { signal });
    window.addEventListener("pointerdown", (event) => this.#pullTrigger(event), { signal });
    window.addEventListener("pointermove", (event) => this.#moveMouse(event), { signal });
    for (const ending of ["pointerup", "pointercancel"] as const) {
      window.addEventListener(ending, (event) => this.#releaseTrigger(event), { signal });
    }
  }

  read(): Omit<PlayerInput, "aim"> {
    const dash = this.#wantsDash;
    const shoot = this.#wantsShot || this.#isTriggerHeld;
    this.#wantsDash = false;
    this.#wantsShot = false;
    return {
      moveX: this.#direction(LEFT, RIGHT),
      moveY: this.#direction(UP, DOWN),
      dash,
      shoot,
    };
  }

  aimFrom(self: Point): number {
    return Math.atan2(this.#mouse.y - self.y, this.#mouse.x - self.x);
  }

  lookAhead(): Point {
    return {
      x: (this.#mouse.x - window.innerWidth / 2) * LOOK_AHEAD,
      y: (this.#mouse.y - window.innerHeight / 2) * LOOK_AHEAD,
    };
  }

  letGo(): void {
    this.#held.clear();
    this.#isTriggerHeld = false;
    this.#wantsDash = false;
    this.#wantsShot = false;
  }

  #press(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey) return;
    if (event.code === "Space" || event.code.startsWith("Arrow")) event.preventDefault();
    if (event.code === "Space" && !event.repeat) this.#wantsDash = true;
    this.#held.add(event.code);
  }

  #moveMouse({ pointerType, clientX, clientY }: PointerEvent): void {
    if (pointerType === "touch") return;
    this.#mouse = { x: clientX, y: clientY };
  }

  #pullTrigger({ pointerType, button }: PointerEvent): void {
    if (pointerType === "touch" || button !== 0) return;
    this.#isTriggerHeld = true;
    this.#wantsShot = true;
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
