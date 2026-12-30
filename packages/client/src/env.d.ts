/** Set by `infra/site.ts`. Missing on your own machine, where there is no signing in. */
interface ImportMetaEnv {
  readonly VITE_SIGN_IN_ISSUER?: string;
  readonly VITE_SIGN_IN_CLIENT?: string;
  readonly VITE_SIGN_IN_PAGE?: string;
}
