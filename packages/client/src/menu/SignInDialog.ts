import { SHORTEST_PASSWORD } from "@deadseed/shared/lobby";
import { type FirstTime, Refusal } from "../online/Cognito.ts";
import type { Accounts } from "../online/signIn.ts";
import { find } from "../page.ts";
import { type Field, problemWords, STEPS, type StepName } from "./signInSteps.ts";

/** The box for signing in, making an account and getting back into one. */
export class SignInDialog {
  readonly #accounts: Accounts;
  readonly #onSignedIn: () => void;
  readonly #dialog = find("account-dialog", HTMLDialogElement);
  readonly #form = find("account-form", HTMLFormElement);
  readonly #title = find("account-title", HTMLElement);
  readonly #hint = find("account-hint", HTMLElement);
  readonly #problem = find("account-problem", HTMLElement);
  readonly #submit = find("account-submit", HTMLButtonElement);
  readonly #links = find("account-links", HTMLElement);
  readonly #reveal = find("account-reveal", HTMLInputElement);
  readonly #boxes: Readonly<Record<Field, HTMLInputElement>> = {
    email: find("account-email", HTMLInputElement),
    password: find("account-password", HTMLInputElement),
    code: find("account-code", HTMLInputElement),
  };
  #step: StepName = "signIn";
  #firstTime: FirstTime | undefined;

  constructor(accounts: Accounts, onSignedIn: () => void) {
    this.#accounts = accounts;
    this.#onSignedIn = onSignedIn;
    this.#form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#attempt(() => this.#submitStep());
    });
    this.#reveal.addEventListener("change", () => this.#showPassword(this.#reveal.checked));
    find("account-close", HTMLButtonElement).addEventListener("click", () => this.#dialog.close());
    this.#dialog.addEventListener("close", () => {
      this.#boxes.password.value = "";
    });
  }

  open(step: "signIn" | "signUp"): void {
    this.#go(step);
    this.#dialog.showModal();
    this.#focusFirstBox();
  }

  #go(name: StepName): void {
    this.#step = name;
    const { title, hint = "", fields, action, isNewPassword = false, links } = STEPS[name];
    this.#title.textContent = title;
    this.#hint.textContent = hint;
    this.#hint.hidden = !hint;
    this.#submit.textContent = action;
    this.#problem.textContent = "";
    for (const [field, box] of Object.entries(this.#boxes)) {
      const isShown = fields.some((each) => each === field);
      // Turned off as well as hidden, or an empty one would stop the form from being sent.
      box.disabled = !isShown;
      const row = box.closest<HTMLElement>(".field");
      if (row) row.hidden = !isShown;
    }
    const { password, code } = this.#boxes;
    // These tell password managers whether to fill one in or to offer a new one.
    password.autocomplete = isNewPassword ? "new-password" : "current-password";
    password.minLength = isNewPassword ? SHORTEST_PASSWORD : 0;
    code.value = "";
    this.#showPassword(false);
    this.#links.replaceChildren(...links.map(([words, to]) => this.#linkTo(words, to)));
  }

  #focusFirstBox(): void {
    this.#form.querySelector<HTMLInputElement>("input:enabled")?.focus();
  }

  #linkTo(words: string, to: StepName | "resend"): HTMLButtonElement {
    const link = document.createElement("button");
    link.type = "button";
    link.textContent = words;
    link.addEventListener("click", () => {
      if (to === "resend") {
        void this.#attempt(() => this.#resend());
        return;
      }
      this.#go(to);
      this.#focusFirstBox();
    });
    return link;
  }

  #showPassword(isShown: boolean): void {
    this.#reveal.checked = isShown;
    this.#boxes.password.type = isShown ? "text" : "password";
  }

  /** Accounts treat capitals as different letters, but nobody's email does. */
  get #email(): string {
    return this.#boxes.email.value.trim().toLowerCase();
  }

  async #submitStep(): Promise<void> {
    const { cognito } = this.#accounts;
    const { password, code } = this.#boxes;
    const typedCode = code.value.trim();
    switch (this.#step) {
      case "signIn":
        return this.#signIn();
      case "signUp":
        return this.#signUp();
      case "confirm":
        await cognito.confirm(this.#email, typedCode);
        return this.#signIn();
      case "forgot":
        await cognito.forgotPassword(this.#email);
        return this.#go("reset");
      case "reset":
        await cognito.resetPassword(this.#email, typedCode, password.value);
        return this.#signIn();
      case "choosePassword":
        return this.#choosePassword(password.value);
    }
  }

  async #signIn(): Promise<void> {
    const { cognito, session } = this.#accounts;
    try {
      const result = await cognito.signIn(this.#email, this.#boxes.password.value);
      if ("choosePassword" in result) {
        this.#firstTime = result;
        this.#go("choosePassword");
        this.#boxes.password.value = "";
        return;
      }
      session.start(result);
      this.#finish();
    } catch (error) {
      if (isRefusal(error, "UserNotConfirmedException")) {
        await this.#resend();
        return;
      }
      // Whatever step they came from is done with, so asking for its code again would be no use.
      if (this.#step !== "signIn") this.#go("signIn");
      throw error;
    }
  }

  async #choosePassword(password: string): Promise<void> {
    if (!this.#firstTime) throw new Error("Only someone who was invited gets this far");
    this.#accounts.session.start(await this.#firstTime.choosePassword(password));
    this.#firstTime = undefined;
    this.#finish();
  }

  async #signUp(): Promise<void> {
    try {
      await this.#accounts.cognito.signUp(this.#email, this.#boxes.password.value);
      this.#go("confirm");
    } catch (error) {
      if (!isRefusal(error, "UsernameExistsException")) throw error;
      // They may have started before and never put the code in. This fails if they did.
      await this.#resend().catch(() => {
        throw error;
      });
    }
  }

  async #resend(): Promise<void> {
    await this.#accounts.cognito.resendCode(this.#email);
    this.#go("confirm");
  }

  #finish(): void {
    this.#dialog.close();
    this.#onSignedIn();
  }

  /** Nothing in the box can be used until this is over. */
  async #attempt(action: () => Promise<void>): Promise<void> {
    this.#form.inert = true;
    this.#problem.textContent = "";
    try {
      await action();
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(error);
      this.#problem.textContent = problemWords(error);
    } finally {
      this.#form.inert = false;
      if (this.#dialog.open) this.#focusFirstBox();
    }
  }
}

function isRefusal(error: unknown, reason: string): boolean {
  return error instanceof Refusal && error.reason === reason;
}
