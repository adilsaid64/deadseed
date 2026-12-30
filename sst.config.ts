/// <reference path="./.sst/platform/config.d.ts" />

/** Everything Deadseed uses on AWS. See the README for how to deploy it. */
export default $config({
  app(input) {
    const isProduction = input.stage === "production";
    const region = "eu-west-2";
    return {
      name: "deadseed",
      home: "aws",
      // Lobbies only matter for as long as their match, so nothing here is worth keeping. Players'
      // accounts are, in production.
      removal: isProduction ? "retain" : "remove",
      protect: isProduction,
      providers: {
        aws: { region },
        // Amazon's own provider. The usual one can't set a MicroVM image's size or lifecycle signals.
        "aws-native": { version: "1.89.0", region },
      },
    };
  },
  async run() {
    const { limits } = await import("./infra/limits");
    const { createBudgetAlert } = await import("./infra/budget");
    const { createMatchServer } = await import("./infra/matchServer");
    const { createSignIn } = await import("./infra/signIn");
    const { createLobby } = await import("./infra/lobby");
    const { createSite } = await import("./infra/site");

    // One web address for the game and its lobby, so browsers treat them as the same place.
    const router = new sst.aws.Router("Router");
    const signIn = createSignIn(router);
    const matchServer = createMatchServer();
    createLobby({ router, signIn, matchServer, limits });
    createSite({ router, signIn });
    createBudgetAlert(limits);

    return { game: router.url, players: signIn.consoleUrl };
  },
});
