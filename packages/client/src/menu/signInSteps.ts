import { SHORTEST_PASSWORD } from "@deadseed/shared/lobby";
import { Refusal } from "../online/Cognito.ts";

export type Field = "email" | "password" | "code";
export type StepName = "signIn" | "signUp" | "confirm" | "forgot" | "reset" | "choosePassword";

/** One screen of the box. They are all the same form, with different parts showing. */
interface Step {
  readonly title: string;
  readonly hint?: string;
  readonly fields: readonly Field[];
  readonly action: string;
  /** Whether the password is one they are choosing now. */
  readonly isNewPassword?: boolean;
  readonly links: readonly (readonly [words: string, to: StepName | "resend"])[];
}

const PASSWORD_HINT = `Use at least ${SHORTEST_PASSWORD} characters. A few random words work well.`;

export const STEPS: Readonly<Record<StepName, Step>> = {
  signIn: {
    title: "Sign in",
    fields: ["email", "password"],
    action: "Sign in",
    links: [
      ["Create an account", "signUp"],
      ["Forgot your password?", "forgot"],
    ],
  },
  signUp: {
    title: "Create an account",
    hint: PASSWORD_HINT,
    fields: ["email", "password"],
    action: "Create account",
    isNewPassword: true,
    links: [["I already have an account", "signIn"]],
  },
  confirm: {
    title: "Check your email",
    hint: "We sent you a code, to make sure the address is yours. It may be in your spam.",
    fields: ["code"],
    action: "Confirm",
    links: [
      ["Send another code", "resend"],
      ["Back", "signIn"],
    ],
  },
  forgot: {
    title: "Forgot your password?",
    hint: "We'll email you a code to choose a new one.",
    fields: ["email"],
    action: "Send code",
    links: [["Back", "signIn"]],
  },
  reset: {
    title: "Choose a new password",
    hint: `If that address has an account, a code is on its way. ${PASSWORD_HINT}`,
    fields: ["code", "password"],
    action: "Save and sign in",
    isNewPassword: true,
    links: [["Back", "forgot"]],
  },
  choosePassword: {
    title: "Choose a password",
    hint: `The one you were emailed was only to get you in. ${PASSWORD_HINT}`,
    fields: ["password"],
    action: "Save and sign in",
    isNewPassword: true,
    links: [],
  },
};

/** What to say when Cognito says no. Anything else is a problem with the connection. */
const REFUSALS: Readonly<Record<string, string>> = {
  NotAuthorizedException: "Wrong email or password. After a lot of tries, wait a few minutes.",
  UsernameExistsException: "That email already has an account. Sign in instead.",
  CodeMismatchException: "That code isn't right. Check the newest email.",
  ExpiredCodeException: "That code has run out. Ask for another one.",
  InvalidPasswordException: PASSWORD_HINT,
  InvalidParameterException: "Something there isn't right. Check what you typed.",
  LimitExceededException: "Too many tries. Wait a while, then try again.",
  TooManyRequestsException: "Too many tries. Wait a while, then try again.",
  TooManyFailedAttemptsException: "Too many tries. Wait a while, then try again.",
  CodeDeliveryFailureException: "We couldn't send that email. Check the address.",
};

/** What to tell the player when something goes wrong. */
export function problemWords(error: unknown): string {
  if (!(error instanceof Refusal)) return "Can't reach your account right now. Try again.";
  return REFUSALS[error.reason] ?? "That didn't work. Try again.";
}
