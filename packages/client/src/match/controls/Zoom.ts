import { find } from "../../page.ts";

/** How much closer than usual, as a multiple. */
const STEPS = [0.8, 1, 1.25, 1.5, 1.8] as const;
const USUAL = { computer: 1, phone: 1.25 } as const;
const SAVED_AS = "zoom";

/** How close the camera is. Everyone picks their own, and this device remembers it. */
export class Zoom {
  readonly #listening = new AbortController();
  readonly #out = find("zoom-out", HTMLButtonElement);
  readonly #in = find("zoom-in", HTMLButtonElement);
  #step = startingStep();

  constructor() {
    const { signal } = this.#listening;
    this.#out.addEventListener("click", () => this.#change(-1), { signal });
    this.#in.addEventListener("click", () => this.#change(1), { signal });
    // Touching the buttons mustn't also shoot, or press a thumb stick.
    find("zoom", HTMLElement).addEventListener("pointerdown", (event) => event.stopPropagation(), {
      signal,
    });
    window.addEventListener("keydown", (event) => this.#press(event), { signal });
    this.#showLimits();
  }

  get closeness(): number {
    return STEPS[this.#step] ?? USUAL.computer;
  }

  stop(): void {
    this.#listening.abort();
  }

  /** With Ctrl, they are for zooming the whole page. */
  #press({ code, ctrlKey, metaKey }: KeyboardEvent): void {
    if (ctrlKey || metaKey) return;
    if (code === "Minus" || code === "NumpadSubtract") this.#change(-1);
    if (code === "Equal" || code === "NumpadAdd") this.#change(1);
  }

  #change(by: 1 | -1): void {
    // Or the space bar would press the button again, instead of dashing.
    this.#out.blur();
    this.#in.blur();
    if (!STEPS[this.#step + by]) return;
    this.#step += by;
    localStorage.setItem(SAVED_AS, String(this.closeness));
    this.#showLimits();
  }

  #showLimits(): void {
    this.#out.ariaDisabled = String(this.#step === 0);
    this.#in.ariaDisabled = String(this.#step === STEPS.length - 1);
  }
}

function startingStep(): number {
  const steps: readonly number[] = STEPS;
  const saved = steps.indexOf(Number(localStorage.getItem(SAVED_AS)));
  if (saved !== -1) return saved;
  const isPhone = window.matchMedia("(pointer: coarse)").matches;
  return steps.indexOf(isPhone ? USUAL.phone : USUAL.computer);
}
