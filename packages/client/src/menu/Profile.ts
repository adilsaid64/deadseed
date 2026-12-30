import { readProfile } from "../online/lobby.ts";
import { signIn } from "../online/signIn.ts";
import { NamePicker } from "./NamePicker.ts";
import { StatsPanel } from "./StatsPanel.ts";

/** Your name and stats, on the menu. */
export class Profile {
  readonly #name = new NamePicker();
  readonly #stats = new StatsPanel();
  #isNameless = false;

  hide(): void {
    this.#isNameless = false;
    this.#name.hide();
    this.#stats.hide();
  }

  /** Nobody needs this to play, so problems are quiet. */
  async refresh(): Promise<void> {
    try {
      const { name, stats } = await readProfile();
      this.#isNameless = !name;
      this.#name.show(name);
      this.#stats.show(stats);
    } catch (error) {
      console.warn("Couldn't get your name and stats", error);
      this.hide();
    }
  }

  /** On your own machine every new tab is someone new, so being asked each time would only annoy. */
  askNewcomerForName(): void {
    if (signIn.isNeeded && this.#isNameless) this.#name.open();
  }
}
