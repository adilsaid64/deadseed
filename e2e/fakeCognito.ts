import type { BrowserContext } from "@playwright/test";
import { COGNITO } from "../playwright.config.ts";

interface FakeAccount {
  password: string;
  status: "unconfirmed" | "invited" | "ready";
}

/** The parts of any request that this looks at. */
interface Details {
  readonly Username?: string;
  readonly Password?: string;
  readonly ConfirmationCode?: string;
  readonly AuthFlow?: string;
  readonly AuthParameters?: { readonly USERNAME: string; readonly PASSWORD: string };
  readonly ChallengeResponses?: { readonly USERNAME: string; readonly NEW_PASSWORD: string };
}
type Answer = object | { readonly refusal: string };

/** The only one that works. */
export const CODE = "123456";

/** Stands in for Amazon's service for accounts, and remembers them. */
export class FakeCognito {
  readonly accounts = new Map<string, FakeAccount>();
  /** What it was asked to do, in order. */
  readonly asked: string[] = [];
  /** How long each pass lasts. */
  passSeconds = 3600;

  async answerFor(context: BrowserContext): Promise<void> {
    await context.route(`${COGNITO}/**`, async (route) => {
      const request = route.request();
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
      if (request.method() === "OPTIONS") return route.fulfill({ headers });
      const operation = request.headers()["x-amz-target"]?.split(".")[1] ?? "";
      this.asked.push(operation);
      const answer = this.#answer(operation, request.postDataJSON() as Details);
      return "refusal" in answer
        ? route.fulfill({ headers, status: 400, json: { __type: answer.refusal } })
        : route.fulfill({ headers, json: answer });
    });
  }

  #answer(operation: string, details: Details): Answer {
    const email = details.Username ?? "";
    const account = this.accounts.get(email);
    const isRightCode = details.ConfirmationCode === CODE;
    switch (operation) {
      case "InitiateAuth":
        return this.#signIn(details);
      case "RespondToAuthChallenge": {
        const { USERNAME = "", NEW_PASSWORD = "" } = details.ChallengeResponses ?? {};
        this.accounts.set(USERNAME, { password: NEW_PASSWORD, status: "ready" });
        return this.#passes();
      }
      case "SignUp":
        if (account) return { refusal: "UsernameExistsException" };
        this.accounts.set(email, { password: details.Password ?? "", status: "unconfirmed" });
        return {};
      case "ResendConfirmationCode":
        return account?.status === "unconfirmed" ? {} : { refusal: "InvalidParameterException" };
      case "ConfirmSignUp":
        if (!account || !isRightCode) return { refusal: "CodeMismatchException" };
        account.status = "ready";
        return {};
      case "ConfirmForgotPassword":
        if (!account || !isRightCode) return { refusal: "CodeMismatchException" };
        account.password = details.Password ?? "";
        return {};
      // These say the same whether or not there is any such account.
      case "ForgotPassword":
      case "RevokeToken":
        return {};
      default:
        return { refusal: "InvalidAction" };
    }
  }

  #signIn({ AuthFlow, AuthParameters }: Details): Answer {
    if (AuthFlow === "REFRESH_TOKEN_AUTH") return this.#passes();
    const { USERNAME = "", PASSWORD } = AuthParameters ?? {};
    const account = this.accounts.get(USERNAME);
    if (account?.password !== PASSWORD) return { refusal: "NotAuthorizedException" };
    if (account?.status === "unconfirmed") return { refusal: "UserNotConfirmedException" };
    if (account?.status === "invited") {
      return { ChallengeName: "NEW_PASSWORD_REQUIRED", Session: "first-time" };
    }
    return this.#passes();
  }

  #passes(): Answer {
    return {
      AuthenticationResult: {
        AccessToken: "anns-pass",
        RefreshToken: "anns-refresh",
        ExpiresIn: this.passSeconds,
      },
    };
  }
}
