import { SHORTEST_PASSWORD } from "../packages/shared/src/lobby";

export type SignIn = ReturnType<typeof createSignIn>;

/** Accounts for players. Anyone with an email address can make one, from the game's own menu. */
export function createSignIn(router: sst.aws.Router) {
  const region = aws.getRegionOutput().region;

  const accounts = new aws.cognito.UserPool("Players", {
    usernameAttributes: ["email"],
    autoVerifiedAttributes: ["email"],
    adminCreateUserConfig: {
      allowAdminCreateUserOnly: false,
      inviteMessageTemplate: {
        emailSubject: "You're invited to play Deadseed",
        emailMessage: $interpolate`Play at ${router.url}<br><br>Sign in as {username}<br>Temporary password: {####}`,
        smsMessage: "Deadseed: sign in as {username} with {####}",
      },
    },
    // For new accounts, and for forgotten passwords.
    verificationMessageTemplate: {
      defaultEmailOption: "CONFIRM_WITH_CODE",
      emailSubject: "Your Deadseed code",
      emailMessage:
        "Your Deadseed code is <b>{####}</b>.<br><br>If you didn't ask for it, you can ignore this email.",
    },
    accountRecoverySetting: { recoveryMechanisms: [{ name: "verified_email", priority: 1 }] },
    passwordPolicy: {
      minimumLength: SHORTEST_PASSWORD,
      requireLowercase: false,
      requireNumbers: false,
      requireSymbols: false,
      requireUppercase: false,
      temporaryPasswordValidityDays: 7,
    },
    deletionProtection: $app.protect ? "ACTIVE" : "INACTIVE",
  });

  const browser = new aws.cognito.UserPoolClient("Browser", {
    userPoolId: accounts.id,
    // Browsers can't keep a secret.
    generateSecret: false,
    explicitAuthFlows: ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"],
    preventUserExistenceErrors: "ENABLED",
    // Minutes that someone who was invited has to choose their password. It can't be any longer.
    authSessionValidity: 15,
    accessTokenValidity: 60,
    idTokenValidity: 60,
    refreshTokenValidity: 30,
    tokenValidityUnits: { accessToken: "minutes", idToken: "minutes", refreshToken: "days" },
  });

  return {
    clientId: browser.id,
    issuer: $interpolate`https://${accounts.endpoint}`,
    /** Where you see and remove players. */
    consoleUrl: $interpolate`https://${region}.console.aws.amazon.com/cognito/v2/idp/user-pools/${accounts.id}/user-management/users?region=${region}`,
  };
}
