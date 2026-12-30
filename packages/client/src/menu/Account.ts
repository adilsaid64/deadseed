import { signIn } from "../online/signIn.ts";
import { find } from "../page.ts";

/** The menu's buttons for signing in and out. */
export class Account {
  readonly #signInButton = find("sign-in", HTMLButtonElement);
  readonly #signOutButton = find("sign-out", HTMLButtonElement);
  readonly #report: (problem: string) => void;

  /** Reports any problem in words for the player. */
  constructor(report: (problem: string) => void) {
    this.#report = report;
    this.#signInButton.addEventListener("click", () => void this.#leaveTo(signIn.start));
    this.#signOutButton.addEventListener("click", () => void this.#leaveTo(signIn.end));
  }

  /** Finishes signing in, if they have just come back from the sign-in page. */
  async resume(): Promise<void> {
    await this.#attempt(signIn.resume, "Couldn't sign you in. Try again.");
  }

  /** Shows whichever button they need. Returns whether they can play. */
  async refresh(): Promise<boolean> {
    const isSignedIn = await signIn.isSignedIn();
    this.#signInButton.hidden = isSignedIn;
    this.#signOutButton.hidden = !(signIn.isNeeded && isSignedIn);
    return isSignedIn;
  }

  async #leaveTo(leave: () => Promise<void>): Promise<void> {
    await this.#attempt(leave, "Can't reach the sign-in page right now. Try again.");
  }

  async #attempt(action: () => Promise<void>, problem: string): Promise<void> {
    try {
      await action();
    } catch (error) {
      console.error(error);
      this.#report(problem);
    }
  }
}
