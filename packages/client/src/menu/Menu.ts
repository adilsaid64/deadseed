import { paintTitle } from "../art/title.ts";
import { connectToMatch, type MatchConnection } from "../online/connect.ts";
import { LobbyProblem } from "../online/lobby.ts";
import { type JoinedMatch, joinAnyMatch } from "../online/play.ts";
import { find, write } from "../page.ts";
import { Account } from "./Account.ts";
import { Backdrop } from "./Backdrop.ts";
import { Profile } from "./Profile.ts";

const GETTING_READY = "Getting your match ready…";
const ALL_FULL = "Every match is full. You'll go in as soon as there's room.";

type OnMatch = (code: string, room: MatchConnection) => void;

/** The page you land on, where you sign in and then get into a match. */
export class Menu {
  readonly #onMatch: OnMatch;
  readonly #menu = find("menu", HTMLElement);
  readonly #title = find("title", HTMLCanvasElement);
  readonly #joinForm = find("join", HTMLFormElement);
  readonly #codeBox = find("code", HTMLInputElement);
  readonly #playButton = find("play", HTMLButtonElement);
  readonly #giveUpButton = find("give-up", HTMLButtonElement);
  readonly #message = find("message", HTMLElement);
  /** Everything they could press that would get in the way of joining a match. */
  readonly #choices = [this.#playButton, this.#joinForm, find("corner", HTMLElement)];
  readonly #backdrop = new Backdrop();
  readonly #profile = new Profile();
  readonly #account = new Account(() => void this.#welcome());
  #isJoining = false;

  /** Calls back once someone has joined a match. */
  constructor(onMatch: OnMatch) {
    this.#onMatch = onMatch;
    this.#playButton.addEventListener("click", () => void this.#join(() => this.#findPlace()));
    this.#joinForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#join(async () => {
        const code = this.#typedCode;
        return { code, room: await connectToMatch(code) };
      });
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
    if (!this.#menu.hidden && !this.#isJoining) this.#profile.askNewcomerForName();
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

  /** Leaves them on the menu if they change their mind. */
  async #join(getIn: () => Promise<JoinedMatch | undefined>): Promise<void> {
    this.#setJoining(true);
    this.#message.textContent = GETTING_READY;
    try {
      const joined = await getIn();
      this.#message.textContent = "";
      if (joined) this.#onMatch(joined.code, joined.room);
    } catch (error) {
      if (!(error instanceof LobbyProblem)) console.error(error);
      this.#message.textContent =
        error instanceof LobbyProblem ? error.message : "Couldn't join that match. Try again.";
      // Being turned away can mean their sign-in ran out.
      await this.#showWhatTheyCanDo();
    } finally {
      this.#setJoining(false);
    }
  }

  async #findPlace(): Promise<JoinedMatch | undefined> {
    const giveUp = new AbortController();
    this.#giveUpButton.addEventListener("click", () => giveUp.abort(), { signal: giveUp.signal });
    try {
      return await joinAnyMatch({
        // Whoever followed a friend's link, or refreshed the page, wants that match.
        first: this.#codeBox.checkValidity() ? this.#typedCode : undefined,
        signal: giveUp.signal,
        onWaiting: (isWaiting) => {
          this.#giveUpButton.hidden = !isWaiting;
          write(this.#message, isWaiting ? ALL_FULL : GETTING_READY);
        },
      });
    } finally {
      // Also stops listening to the button.
      giveUp.abort();
      this.#giveUpButton.hidden = true;
    }
  }

  get #typedCode(): string {
    return this.#codeBox.value.trim().toUpperCase();
  }

  #setJoining(isJoining: boolean): void {
    this.#isJoining = isJoining;
    for (const choice of this.#choices) choice.inert = isJoining;
  }

  async #showWhatTheyCanDo(): Promise<void> {
    const canPlay = await this.#account.refresh();
    this.#playButton.hidden = !canPlay;
    this.#joinForm.hidden = !canPlay;
    if (canPlay) await this.#profile.refresh();
    else this.#profile.hide();
  }
}

/** A shared link has the code after a #. Anything that can't be a code is ignored. */
function codeInLink(): string {
  return /^#([A-Za-z0-9]+)$/.exec(location.hash)?.[1] ?? "";
}
