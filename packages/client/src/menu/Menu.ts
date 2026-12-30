import { paintTitle } from "../art/title.ts";
import { connectToMatch, type MatchConnection } from "../online/connect.ts";
import { createLobby, LobbyProblem } from "../online/lobby.ts";
import { signIn } from "../online/signIn.ts";
import { find } from "../page.ts";
import { Backdrop } from "./Backdrop.ts";

type OnMatch = (code: string, room: MatchConnection) => void;

/** The page you land on, where you sign in and then create or join a match. */
export class Menu {
  readonly #onMatch: OnMatch;
  readonly #menu = find("menu", HTMLElement);
  readonly #title = find("title", HTMLCanvasElement);
  readonly #joinForm = find("join", HTMLFormElement);
  readonly #codeBox = find("code", HTMLInputElement);
  readonly #createButton = find("create", HTMLButtonElement);
  readonly #signInButton = find("sign-in", HTMLButtonElement);
  readonly #signOutButton = find("sign-out", HTMLButtonElement);
  readonly #message = find("message", HTMLElement);
  readonly #backdrop = new Backdrop();

  /** Calls back once someone has joined a match. */
  constructor(onMatch: OnMatch) {
    this.#onMatch = onMatch;
    this.#createButton.addEventListener("click", () => void this.#play(createLobby));
    this.#joinForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#play(async () => this.#codeBox.value.trim().toUpperCase());
    });
    this.#signInButton.addEventListener("click", () => void this.#goTo(signIn.start));
    this.#signOutButton.addEventListener("click", () => void this.#goTo(signIn.end));
  }

  /** For when the page first loads. */
  async open(): Promise<void> {
    this.show("");
    try {
      await signIn.resume();
    } catch (error) {
      console.error(error);
      this.#message.textContent = "Couldn't sign you in. Try again.";
    }
    // A shared link has the code after a #.
    this.#codeBox.value = decodeURIComponent(location.hash.slice(1));
    await this.#showWhatTheyCanDo();
  }

  show(message: string): void {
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
    const isSignedIn = await signIn.isSignedIn();
    this.#signInButton.hidden = isSignedIn;
    this.#createButton.hidden = !isSignedIn;
    this.#joinForm.hidden = !isSignedIn;
    this.#signOutButton.hidden = !(signIn.isNeeded && isSignedIn);
  }

  /** Leaves for another page, unless it can't be reached. */
  async #goTo(leave: () => Promise<void>): Promise<void> {
    try {
      await leave();
    } catch (error) {
      console.error(error);
      this.#message.textContent = "Can't reach the sign-in page right now. Try again.";
    }
  }
}
