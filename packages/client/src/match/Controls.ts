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

  constructor() {
    const { signal } = this.#listening;
    window.addEventListener("keydown", (event) => this.#press(event), { signal });
    window.addEventListener("keyup", (event) => this.#held.delete(event.code), { signal });
    window.addEventListener("blur", () => this.#held.clear(), { signal });
    window.addEventListener(
      "pointermove",
      (event) => {
        this.mouse = { x: event.clientX, y: event.clientY };
      },
      { signal },
    );
  }

  /** What to do this tick. A tap of the dash key counts once, however short it was. */
  read(aim: number): PlayerInput {
    const dash = this.#wantsDash;
    this.#wantsDash = false;
    return {
      moveX: this.#direction(LEFT, RIGHT),
      moveY: this.#direction(UP, DOWN),
      aim,
      dash,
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

  #direction(back: readonly string[], forward: readonly string[]): number {
    const isHeld = (codes: readonly string[]): boolean =>
      codes.some((code) => this.#held.has(code));
    return Number(isHeld(forward)) - Number(isHeld(back));
  }
}
