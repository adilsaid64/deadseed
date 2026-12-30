import type { PlayerInput } from "@deadseed/shared";

const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];
const UP = ["KeyW", "ArrowUp"];
const DOWN = ["KeyS", "ArrowDown"];

/** Keeps track of the keyboard and mouse. */
export class Controls {
  /** Where the mouse is on the page. */
  mouse = { x: window.innerWidth / 2 + 80, y: window.innerHeight / 2 };
  readonly #held = new Set<string>();
  readonly #listening = new AbortController();
  #wantsDash = false;
  #isTriggerHeld = false;
  #wantsShot = false;

  constructor() {
    const { signal } = this.#listening;
    window.addEventListener("keydown", (event) => this.#press(event), { signal });
    window.addEventListener("keyup", (event) => this.#held.delete(event.code), { signal });
    window.addEventListener("pointerdown", (event) => this.#pullTrigger(event), { signal });
    for (const ending of ["pointerup", "pointercancel"] as const) {
      window.addEventListener(ending, () => this.#releaseTrigger(), { signal });
    }
    window.addEventListener("blur", () => this.#letGo(), { signal });
    window.addEventListener(
      "pointermove",
      (event) => {
        this.mouse = { x: event.clientX, y: event.clientY };
      },
      { signal },
    );
  }

  /** What to do this tick. A tap of the dash key or a click counts once, however short it was. */
  read(aim: number): PlayerInput {
    const dash = this.#wantsDash;
    const shoot = this.#wantsShot || this.#isTriggerHeld;
    this.#wantsDash = false;
    this.#wantsShot = false;
    return {
      moveX: this.#direction(LEFT, RIGHT),
      moveY: this.#direction(UP, DOWN),
      aim,
      dash,
      shoot,
    };
  }

  stop(): void {
    this.#listening.abort();
  }

  #press(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey) return;
    if (event.code === "Space" || event.code.startsWith("Arrow")) event.preventDefault();
    if (event.code === "Space" && !event.repeat) this.#wantsDash = true;
    this.#held.add(event.code);
  }

  #pullTrigger(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.#isTriggerHeld = true;
    this.#wantsShot = true;
  }

  #releaseTrigger(): void {
    this.#isTriggerHeld = false;
  }

  /** The page stops hearing about keys once it isn't in front. */
  #letGo(): void {
    this.#held.clear();
    this.#releaseTrigger();
  }

  #direction(back: readonly string[], forward: readonly string[]): number {
    const isHeld = (codes: readonly string[]): boolean =>
      codes.some((code) => this.#held.has(code));
    return Number(isHeld(forward)) - Number(isHeld(back));
  }
}
