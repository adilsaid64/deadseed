import { NAME_LENGTH } from "@deadseed/shared/lobby";
import { LobbyProblem, saveName } from "../online/lobby.ts";
import { find } from "../page.ts";

/** The button with your name on it, and the box it opens to change it. */
export class NamePicker {
  readonly #button = find("name", HTMLButtonElement);
  readonly #dialog = find("name-dialog", HTMLDialogElement);
  readonly #form = find("name-form", HTMLFormElement);
  readonly #box = find("name-box", HTMLInputElement);
  readonly #cancel = find("name-cancel", HTMLButtonElement);
  readonly #problem = find("name-problem", HTMLElement);
  #name: string | undefined;

  constructor() {
    this.#box.minLength = NAME_LENGTH.least;
    this.#box.maxLength = NAME_LENGTH.most;
    this.#button.addEventListener("click", () => this.open());
    this.#cancel.addEventListener("click", () => this.#dialog.close());
    this.#form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#save();
    });
  }

  hide(): void {
    this.#button.hidden = true;
  }

  show(name: string | undefined): void {
    this.#name = name;
    this.#button.hidden = false;
    this.#button.textContent = name ? `Name: ${name}` : "Choose a name";
  }

  open(): void {
    this.#box.value = this.#name ?? "";
    this.#problem.textContent = "";
    this.#dialog.showModal();
  }

  async #save(): Promise<void> {
    this.#form.inert = true;
    try {
      this.show(await saveName(this.#box.value));
      this.#dialog.close();
    } catch (error) {
      if (!(error instanceof LobbyProblem)) console.error(error);
      this.#problem.textContent =
        error instanceof LobbyProblem ? error.message : "Couldn't save that. Try again.";
    } finally {
      this.#form.inert = false;
    }
  }
}
