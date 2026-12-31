import { LOCAL_PLAYER_HEADER } from "@deadseed/shared/lobby";
import { Cognito } from "./Cognito.ts";
import { Session } from "./Session.ts";

/** Where accounts are kept, and who is using one on this device. */
export interface Accounts {
  readonly cognito: Cognito;
  readonly session: Session;
}

interface SignIn {
  /** Missing on your own machine, where there is no signing in. */
  readonly accounts?: Accounts;
  isSignedIn(): Promise<boolean>;
  /** For when the lobby won't take their sign-in any more, so they can sign in again. */
  forget(): void;
  /** Proves to the lobby who is asking. */
  headers(): Promise<Record<string, string>>;
}

const { VITE_SIGN_IN_ISSUER, VITE_SIGN_IN_CLIENT } = import.meta.env;

/**
 * This only decides what the page shows. The lobby checks every request itself, so changing this in
 * a browser gets nobody in.
 */
export const signIn: SignIn =
  VITE_SIGN_IN_ISSUER && VITE_SIGN_IN_CLIENT
    ? withAccounts(new Cognito(VITE_SIGN_IN_ISSUER, VITE_SIGN_IN_CLIENT))
    : withoutAccounts();

function withoutAccounts(): SignIn {
  return {
    isSignedIn: async () => true,
    forget: () => {},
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

function withAccounts(cognito: Cognito): SignIn {
  const session = new Session(cognito);
  return {
    accounts: { cognito, session },
    // Losing your connection doesn't sign you out.
    isSignedIn: () => session.passes().then(Boolean, () => true),
    forget: () => session.forget(),
    async headers() {
      const passes = await session.passes();
      return passes ? { authorization: `Bearer ${passes.access}` } : {};
    },
  };
}
