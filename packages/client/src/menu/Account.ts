import { signIn } from "../online/signIn.ts";
import { find } from "../page.ts";
import { SignInDialog } from "./SignInDialog.ts";

/** The menu's buttons for signing in and out, and for making an account. */
export class Account {
  readonly #signInButton = find("sign-in", HTMLButtonElement);
  readonly #signUpButton = find("sign-up", HTMLButtonElement);
  readonly #signOutButton = find("sign-out", HTMLButtonElement);

  /** Calls back whenever someone has signed in or out. */
  constructor(onChange: () => void) {
    const { accounts } = signIn;
    if (!accounts) return;
    const dialog = new SignInDialog(accounts, onChange);
    this.#signInButton.addEventListener("click", () => dialog.open("signIn"));
    this.#signUpButton.addEventListener("click", () => dialog.open("signUp"));
    this.#signOutButton.addEventListener("click", () => {
      void accounts.session.end();
      onChange();
    });
  }

  /** Shows whichever buttons they need. Returns whether they can play. */
  async refresh(): Promise<boolean> {
    const isSignedIn = await signIn.isSignedIn();
    this.#signInButton.hidden = isSignedIn;
    this.#signUpButton.hidden = isSignedIn;
    this.#signOutButton.hidden = !(signIn.accounts && isSignedIn);
    return isSignedIn;
  }
}
