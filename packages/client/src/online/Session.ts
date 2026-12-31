import { type Cognito, type Passes, Refusal } from "./Cognito.ts";

const SAVED_AS = "passes";
/** Renewed this long before it runs out, so it never does so on the way to the lobby. */
const SPARE_MS = 30_000;

/** Remembers who is signed in on this device, from one visit to the next. */
export class Session {
  readonly #cognito: Cognito;
  #renewing: Promise<Passes | undefined> | undefined;

  constructor(cognito: Cognito) {
    this.#cognito = cognito;
  }

  start(passes: Passes): void {
    localStorage.setItem(SAVED_AS, JSON.stringify(passes));
  }

  async end(): Promise<void> {
    const passes = saved();
    this.forget();
    // They are signed out here even if this can't be reached.
    if (passes) await this.#cognito.revoke(passes).catch(() => {});
  }

  forget(): void {
    localStorage.removeItem(SAVED_AS);
  }

  /** Nothing if they have to sign in again. Fails if it can't tell yet, such as with no connection. */
  async passes(): Promise<Passes | undefined> {
    const passes = saved();
    if (!passes || passes.expiresAt - SPARE_MS > Date.now()) return passes;
    this.#renewing ??= this.#renew(passes).finally(() => {
      this.#renewing = undefined;
    });
    return this.#renewing;
  }

  async #renew(old: Passes): Promise<Passes | undefined> {
    try {
      const passes = await this.#cognito.renew(old);
      // They may have signed out while this was on its way.
      if (saved()?.refresh !== old.refresh) return saved();
      this.start(passes);
      return passes;
    } catch (error) {
      if (!(error instanceof Refusal) || error.isOnlyForNow) throw error;
      this.forget();
      return undefined;
    }
  }
}

/** Anything unreadable counts as signed out. */
function saved(): Passes | undefined {
  try {
    const passes = JSON.parse(localStorage.getItem(SAVED_AS) ?? "null") as Passes | null;
    return passes?.access && passes.refresh ? passes : undefined;
  } catch {
    return undefined;
  }
}
