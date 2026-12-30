import type { SignIn } from "./signIn";

interface Settings {
  readonly router: sst.aws.Router;
  readonly signIn: SignIn;
}

/** The files browsers download. Its names for signing in are listed in the client's env.d.ts. */
export function createSite({ router, signIn }: Settings): void {
  new sst.aws.StaticSite("Site", {
    path: "packages/client",
    build: { command: "pnpm build", output: "dist" },
    environment: {
      VITE_SIGN_IN_ISSUER: signIn.issuer,
      VITE_SIGN_IN_CLIENT: signIn.clientId,
      VITE_SIGN_IN_PAGE: signIn.page,
    },
    router: { instance: router },
  });
}
