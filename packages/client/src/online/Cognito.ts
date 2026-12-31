/** Lets someone in for a while, and gets them a new pass when it runs out. */
export interface Passes {
  readonly access: string;
  readonly refresh: string;
  /** By this device's clock. */
  readonly expiresAt: number;
}

/** Someone who was invited has to choose their own password before they get in. */
export interface FirstTime {
  readonly choosePassword: (password: string) => Promise<Passes>;
}

/** Cognito understood, and said no. The reason is one of its own names for errors. */
export class Refusal extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`Cognito refused: ${reason}`);
    this.reason = reason;
  }

  /** Whether the same thing could work later. */
  get isOnlyForNow(): boolean {
    return this.reason === "TooManyRequestsException";
  }
}

interface AuthReply {
  readonly AuthenticationResult?: {
    readonly AccessToken: string;
    readonly RefreshToken?: string;
    readonly ExpiresIn: number;
  };
  readonly ChallengeName?: string;
  readonly Session?: string;
}

/**
 * Amazon's service for accounts, which keeps the passwords. The browser talks straight to it, so
 * they never pass through anything of ours.
 */
export class Cognito {
  readonly #address: string;
  readonly #client: string;

  constructor(issuer: string, client: string) {
    this.#address = `${new URL(issuer).origin}/`;
    this.#client = client;
  }

  async signIn(email: string, password: string): Promise<Passes | FirstTime> {
    const reply = await this.#ask<AuthReply>("InitiateAuth", {
      AuthFlow: "USER_PASSWORD_AUTH",
      AuthParameters: { USERNAME: email, PASSWORD: password },
    });
    const { ChallengeName, Session } = reply;
    if (ChallengeName !== "NEW_PASSWORD_REQUIRED") return passesIn(reply);
    return {
      choosePassword: async (chosen) =>
        passesIn(
          await this.#ask<AuthReply>("RespondToAuthChallenge", {
            ChallengeName,
            Session,
            ChallengeResponses: { USERNAME: email, NEW_PASSWORD: chosen },
          }),
        ),
    };
  }

  async renew({ refresh }: Passes): Promise<Passes> {
    const reply = await this.#ask<AuthReply>("InitiateAuth", {
      AuthFlow: "REFRESH_TOKEN_AUTH",
      AuthParameters: { REFRESH_TOKEN: refresh },
    });
    return passesIn(reply, refresh);
  }

  /** Stops them ever being renewed, even if someone has copied them. */
  async revoke({ refresh }: Passes): Promise<void> {
    await this.#ask("RevokeToken", { Token: refresh });
  }

  /** Emails them a code, to check that the address is theirs. */
  async signUp(email: string, password: string): Promise<void> {
    await this.#ask("SignUp", { Username: email, Password: password });
  }

  async confirm(email: string, code: string): Promise<void> {
    await this.#ask("ConfirmSignUp", { Username: email, ConfirmationCode: code });
  }

  async resendCode(email: string): Promise<void> {
    await this.#ask("ResendConfirmationCode", { Username: email });
  }

  /** Emails a code to whoever has forgotten their password. */
  async forgotPassword(email: string): Promise<void> {
    await this.#ask("ForgotPassword", { Username: email });
  }

  async resetPassword(email: string, code: string, password: string): Promise<void> {
    await this.#ask("ConfirmForgotPassword", {
      Username: email,
      ConfirmationCode: code,
      Password: password,
    });
  }

  async #ask<Reply>(operation: string, details: object): Promise<Reply> {
    const response = await fetch(this.#address, {
      method: "POST",
      headers: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": `AWSCognitoIdentityProviderService.${operation}`,
      },
      body: JSON.stringify({ ClientId: this.#client, ...details }),
    });
    // Some answers are empty.
    const reply = JSON.parse((await response.text()) || "{}") as Reply & { __type?: string };
    if (response.ok) return reply;
    // The name can come with a prefix, up to a #.
    const reason = reply.__type?.split("#").at(-1);
    if (response.status >= 500 || !reason) throw new Error(`Cognito failed: ${response.status}`);
    throw new Refusal(reason);
  }
}

/** Renewing doesn't send another refresh pass, so the one they have is kept. */
function passesIn({ AuthenticationResult: result }: AuthReply, kept?: string): Passes {
  const refresh = result?.RefreshToken ?? kept;
  if (!result || !refresh) throw new Error("Cognito wants something this game can't do");
  return {
    access: result.AccessToken,
    refresh,
    expiresAt: Date.now() + result.ExpiresIn * 1000,
  };
}
