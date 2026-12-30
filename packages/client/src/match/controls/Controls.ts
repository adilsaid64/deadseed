import type { PlayerInput, Point } from "@deadseed/shared";
import { find } from "../../page.ts";
import type { Device } from "./Device.ts";
import { Hands } from "./Hands.ts";
import { KeyboardAndMouse } from "./KeyboardAndMouse.ts";
import { TouchScreen } from "./TouchScreen.ts";

/** Follows whichever device was used last, because some computers have a touch screen too. */
export class Controls {
  readonly #listening = new AbortController();
  readonly #keyboardAndMouse: Device;
  readonly #touchScreen: TouchScreen;
  readonly #hud = find("hud", HTMLElement);
  readonly #hands = new Hands();
  #inUse: Device;

  constructor() {
    const { signal } = this.#listening;
    this.#keyboardAndMouse = new KeyboardAndMouse(signal, this.#hands);
    this.#touchScreen = new TouchScreen(signal, this.#hands);
    const isPhone = window.matchMedia("(pointer: coarse)").matches;
    this.#inUse = isPhone ? this.#touchScreen : this.#keyboardAndMouse;
    this.#showTouchLayout();

    const follow = ({ pointerType }: PointerEvent): void =>
      this.#use(pointerType === "touch" ? this.#touchScreen : this.#keyboardAndMouse);
    window.addEventListener("pointerdown", follow, { signal });
    window.addEventListener("pointermove", follow, { signal });
    window.addEventListener("keydown", () => this.#use(this.#keyboardAndMouse), { signal });
    // The page stops hearing about keys and thumbs once it isn't in front.
    window.addEventListener("blur", () => this.#letGo(), { signal });
  }

  read(aim: number): PlayerInput {
    return { ...this.#inUse.read(), ...this.#hands.read(), aim };
  }

  aimFrom(self: Point): number | undefined {
    return this.#inUse.aimFrom(self);
  }

  lookAhead(): Point {
    return this.#inUse.lookAhead();
  }

  showDash(isReady: boolean): void {
    this.#touchScreen.showDash(isReady);
  }

  stop(): void {
    this.#listening.abort();
    this.#letGo();
  }

  #letGo(): void {
    this.#inUse.letGo();
    this.#hands.letGo();
  }

  #use(device: Device): void {
    if (device === this.#inUse) return;
    this.#inUse.letGo();
    this.#inUse = device;
    this.#showTouchLayout();
  }

  #showTouchLayout(): void {
    this.#hud.classList.toggle("touch", this.#inUse === this.#touchScreen);
  }
}
