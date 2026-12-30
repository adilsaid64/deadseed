export type SignIn = ReturnType<typeof createSignIn>;

/** Accounts for players. Nobody can make their own: you add them in the AWS console. */
export function createSignIn(router: sst.aws.Router) {
  const region = aws.getRegionOutput().region;

  const accounts = new aws.cognito.UserPool("Players", {
    usernameAttributes: ["email"],
    autoVerifiedAttributes: ["email"],
    adminCreateUserConfig: {
      allowAdminCreateUserOnly: true,
      inviteMessageTemplate: {
        emailSubject: "You're invited to play Deadseed",
        emailMessage: $interpolate`Play at ${router.url}<br><br>Sign in as {username}<br>Temporary password: {####}`,
        smsMessage: "Deadseed: sign in as {username} with {####}",
      },
    },
    accountRecoverySetting: { recoveryMechanisms: [{ name: "verified_email", priority: 1 }] },
    passwordPolicy: {
      minimumLength: 12,
      requireLowercase: false,
      requireNumbers: false,
      requireSymbols: false,
      requireUppercase: false,
      temporaryPasswordValidityDays: 7,
    },
    deletionProtection: $app.protect ? "ACTIVE" : "INACTIVE",
  });

  // The page's address must be unique across all of AWS. The end of the pool's id already is.
  const uniqueEnding = accounts.id.apply((id) => id.split("_")[1]?.toLowerCase() ?? "");
  const page = new aws.cognito.UserPoolDomain("SignInPage", {
    userPoolId: accounts.id,
    domain: $interpolate`${$app.name}-${uniqueEnding}`,
  });

  const home = $interpolate`${router.url}/`;
  const browser = new aws.cognito.UserPoolClient("Browser", {
    userPoolId: accounts.id,
    // Browsers can't keep a secret. A one-off code made for each sign-in (PKCE) does its job.
    generateSecret: false,
    allowedOauthFlowsUserPoolClient: true,
    allowedOauthFlows: ["code"],
    allowedOauthScopes: ["openid"],
    supportedIdentityProviders: ["COGNITO"],
    explicitAuthFlows: ["ALLOW_REFRESH_TOKEN_AUTH"],
    callbackUrls: [home],
    logoutUrls: [home],
    preventUserExistenceErrors: "ENABLED",
    accessTokenValidity: 60,
    idTokenValidity: 60,
    refreshTokenValidity: 30,
    tokenValidityUnits: { accessToken: "minutes", idToken: "minutes", refreshToken: "days" },
  });

  return {
    clientId: browser.id,
    issuer: $interpolate`https://${accounts.endpoint}`,
    page: $interpolate`https://${page.domain}.auth.${region}.amazoncognito.com`,
    /** Where you add players. */
    consoleUrl: $interpolate`https://${region}.console.aws.amazon.com/cognito/v2/idp/user-pools/${accounts.id}/user-management/users?region=${region}`,
  };
}
