import { LOCAL_PLAYER_HEADER } from "@deadseed/shared/lobby";
import { UserManager, WebStorageStateStore } from "oidc-client-ts";

/** Who can play. There is no signing in on your own machine, only on AWS. */
export interface SignIn {
  readonly isNeeded: boolean;
  /** Finishes signing in, if the player has just come back from the sign-in page. */
  resume(): Promise<void>;
  isSignedIn(): Promise<boolean>;
  /** Leaves for the sign-in page. */
  start(): Promise<void>;
  end(): Promise<void>;
  /** For when the lobby won't take their sign-in any more, so they can sign in again. */
  forget(): Promise<void>;
  /** Proves to the lobby who is asking. */
  headers(): Promise<Record<string, string>>;
}

const { VITE_SIGN_IN_ISSUER, VITE_SIGN_IN_CLIENT, VITE_SIGN_IN_PAGE } = import.meta.env;

/**
 * This only decides what the page shows. The lobby checks every request itself, so changing this in
 * a browser gets nobody in.
 */
export const signIn: SignIn =
  VITE_SIGN_IN_ISSUER && VITE_SIGN_IN_CLIENT && VITE_SIGN_IN_PAGE
    ? withCognito(VITE_SIGN_IN_ISSUER, VITE_SIGN_IN_CLIENT, VITE_SIGN_IN_PAGE)
    : notNeeded();

function notNeeded(): SignIn {
  return {
    isNeeded: false,
    resume: async () => {},
    isSignedIn: async () => true,
    start: async () => {},
    end: async () => {},
    forget: async () => {},
    headers: async () => ({ [LOCAL_PLAYER_HEADER]: localPlayer() }),
  };
}

/** Made up for each tab, so two of them are two players. Refreshing one doesn't change it. */
function localPlayer(): string {
  const saved = sessionStorage.getItem(LOCAL_PLAYER_HEADER);
  if (saved) return saved;
  const made = crypto.randomUUID();
  sessionStorage.setItem(LOCAL_PLAYER_HEADER, made);
  return made;
}

function withCognito(issuer: string, client: string, page: string): SignIn {
  const home = `${location.origin}/`;
  const users = new UserManager({
    authority: issuer,
    client_id: client,
    redirect_uri: home,
    scope: "openid",
    userStore: new WebStorageStateStore({ store: localStorage }),
  });

  /** Renews a pass that has run out, for as long as Cognito allows. */
  const currentUser = async () => {
    const user = await users.getUser();
    if (!user?.expired) return user;
    return users.signinSilent().catch(() => null);
  };

  return {
    isNeeded: true,
    async resume() {
      const address = new URL(location.href);
      if (!address.searchParams.has("state")) return;
      // The lobby code from a shared link, kept safe while the player was away.
      let hash = "";
      try {
        const user = await users.signinRedirectCallback();
        if (typeof user.state === "string") hash = user.state;
      } finally {
        history.replaceState(null, "", `${address.pathname}${hash}`);
      }
    },
    isSignedIn: async () => Boolean(await currentUser()),
    start: () => users.signinRedirect({ state: location.hash }),
    async end() {
      await users.removeUser();
      location.assign(
        `${page}/logout?${new URLSearchParams({ client_id: client, logout_uri: home })}`,
      );
    },
    forget: () => users.removeUser(),
    async headers() {
      const user = await currentUser();
      return user ? { authorization: `Bearer ${user.access_token}` } : {};
    },
  };
}
