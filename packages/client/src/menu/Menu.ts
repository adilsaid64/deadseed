import { paintTitle } from "../art/title.ts";
import { connectToMatch, type MatchConnection } from "../online/connect.ts";
import { createLobby, LobbyProblem } from "../online/lobby.ts";
import { find } from "../page.ts";
import { Account } from "./Account.ts";
import { Backdrop } from "./Backdrop.ts";
import { Profile } from "./Profile.ts";

type OnMatch = (code: string, room: MatchConnection) => void;

/** The page you land on, where you sign in and then create or join a match. */
export class Menu {
  readonly #onMatch: OnMatch;
  readonly #menu = find("menu", HTMLElement);
  readonly #title = find("title", HTMLCanvasElement);
  readonly #joinForm = find("join", HTMLFormElement);
  readonly #codeBox = find("code", HTMLInputElement);
  readonly #createButton = find("create", HTMLButtonElement);
  readonly #message = find("message", HTMLElement);
  readonly #backdrop = new Backdrop();
  readonly #profile = new Profile();
  readonly #account = new Account(() => void this.#welcome());

  /** Calls back once someone has joined a match. */
  constructor(onMatch: OnMatch) {
    this.#onMatch = onMatch;
    this.#createButton.addEventListener("click", () => void this.#play(createLobby));
    this.#joinForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#play(async () => this.#codeBox.value.trim().toUpperCase());
    });
  }

  /** For when the page first loads. */
  async open(): Promise<void> {
    this.#appear("");
    this.#codeBox.value = codeInLink();
    await this.#welcome();
  }

  /** For when they come back from a match. */
  async reopen(message: string): Promise<void> {
    this.#appear(message);
    await this.#showWhatTheyCanDo();
  }

  /** For whoever is here now, or nobody. */
  async #welcome(): Promise<void> {
    this.#message.textContent = "";
    await this.#showWhatTheyCanDo();
    // They may already be on their way into a match.
    if (!this.#menu.hidden && !this.#menu.inert) this.#profile.askNewcomerForName();
  }

  #appear(message: string): void {
    this.#menu.hidden = false;
    this.#message.textContent = message;
    const seed = Math.floor(Math.random() * 2 ** 31);
    paintTitle(this.#title, seed);
    this.#backdrop.show(seed);
  }

  hide(): void {
    this.#menu.hidden = true;
    this.#backdrop.hide();
  }

  async #play(getCode: () => Promise<string>): Promise<void> {
    this.#menu.inert = true;
    this.#message.textContent = "Getting your match ready…";
    try {
      const code = await getCode();
      this.#onMatch(code, await connectToMatch(code));
    } catch (error) {
      if (!(error instanceof LobbyProblem)) console.error(error);
      this.#message.textContent =
        error instanceof LobbyProblem ? error.message : "Couldn't join that match. Try again.";
      // Being turned away can mean their sign-in ran out.
      await this.#showWhatTheyCanDo();
    } finally {
      this.#menu.inert = false;
    }
  }

  async #showWhatTheyCanDo(): Promise<void> {
    const canPlay = await this.#account.refresh();
    this.#createButton.hidden = !canPlay;
    this.#joinForm.hidden = !canPlay;
    if (canPlay) await this.#profile.refresh();
    else this.#profile.hide();
  }
}

/** A shared link has the code after a #. Anything that can't be a code is ignored. */
function codeInLink(): string {
  return /^#([A-Za-z0-9]+)$/.exec(location.hash)?.[1] ?? "";
}
