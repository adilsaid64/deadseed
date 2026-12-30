import type { Point } from "@deadseed/shared";

/** How far a thumb slides to push a stick all the way, as a share of how wide the stick is. */
const REACH = 0.37;
/** Smaller pushes than this share of the way are a resting thumb. */
const RESTING = 0.25;
/** From here on it counts as pushed all the way. */
const FULL = 0.85;

/** A stick for one thumb. It moves to wherever the thumb lands, so nobody has to look for it. */
export class Stick {
  readonly #base: HTMLElement;
  readonly #knob: HTMLElement;
  #thumb: number | undefined;
  #centre: Point = { x: 0, y: 0 };
  /** Which way it is pushed, and how far. All the way is 1 long. */
  #push: Point = { x: 0, y: 0 };

  constructor(base: HTMLElement) {
    const knob = base.firstElementChild;
    if (!(knob instanceof HTMLElement)) throw new Error("A stick needs a knob");
    this.#base = base;
    this.#knob = knob;
  }

  /** Which way it is pushed, if it is. */
  get angle(): number | undefined {
    return this.#strength > RESTING ? Math.atan2(this.#push.y, this.#push.x) : undefined;
  }

  get isFull(): boolean {
    return this.#strength >= FULL;
  }

  get #strength(): number {
    return Math.hypot(this.#push.x, this.#push.y);
  }

  /** Any other thumb is ignored until this one lets go. */
  press({ pointerId, clientX, clientY }: PointerEvent): void {
    if (this.#thumb !== undefined) return;
    this.#thumb = pointerId;
    this.#centre = { x: clientX, y: clientY };
    this.#base.classList.add("held");
    this.#base.style.translate = `calc(${clientX}px - 50%) calc(${clientY}px - 50%)`;
  }

  slide({ pointerId, clientX, clientY }: PointerEvent): void {
    if (pointerId !== this.#thumb) return;
    const [across, down] = [clientX - this.#centre.x, clientY - this.#centre.y];
    const reach = this.#base.offsetWidth * REACH;
    const distance = Math.max(reach, Math.hypot(across, down));
    this.#pushTo({ x: across / distance, y: down / distance });
  }

  release({ pointerId }: PointerEvent): void {
    if (pointerId === this.#thumb) this.letGo();
  }

  letGo(): void {
    this.#thumb = undefined;
    this.#base.classList.remove("held");
    this.#base.style.translate = "";
    this.#pushTo({ x: 0, y: 0 });
  }

  #pushTo(push: Point): void {
    this.#push = push;
    const reach = this.#base.offsetWidth * REACH;
    this.#knob.style.translate = `${push.x * reach}px ${push.y * reach}px`;
    this.#base.classList.toggle("full", this.isFull);
  }
}
