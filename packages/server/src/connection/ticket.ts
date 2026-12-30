import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/** Who someone is. Only the lobby and the match ever see their account. */
export interface Identity {
  readonly account: string;
  /** What other players see. */
  readonly name: string;
}

interface TicketContents extends Identity {
  readonly id: string;
  readonly expiresAt: number;
}

const TICKET_LIFE_MS = 30_000;

/** Made by the lobby service. Proves to the match who was let in. */
export function signTicket(secret: string, { account, name }: Identity, now = Date.now()): string {
  const contents: TicketContents = {
    id: randomUUID(),
    account,
    name,
    expiresAt: now + TICKET_LIFE_MS,
  };
  const body = Buffer.from(JSON.stringify(contents)).toString("base64url");
  return `${body}.${signatureOf(secret, body)}`;
}

/** Checks tickets for one match, and lets each be used once. */
export class TicketCheck {
  readonly #secret: string;
  readonly #used = new Map<string, number>();

  constructor(secret: string) {
    this.#secret = secret;
  }

  /** Returns whose ticket it is, if it is good. */
  accept(ticket: unknown, now = Date.now()): Identity | undefined {
    if (typeof ticket !== "string") return undefined;
    const [body, signature] = ticket.split(".");
    if (!body || !signature || !isSame(signature, signatureOf(this.#secret, body)))
      return undefined;

    const contents = JSON.parse(Buffer.from(body, "base64url").toString()) as TicketContents;
    this.#forgetExpired(now);
    if (contents.expiresAt < now || this.#used.has(contents.id)) return undefined;
    this.#used.set(contents.id, contents.expiresAt);
    return { account: contents.account, name: contents.name };
  }

  #forgetExpired(now: number): void {
    for (const [id, expiresAt] of this.#used) if (expiresAt < now) this.#used.delete(id);
  }
}

function signatureOf(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

function isSame(a: string, b: string): boolean {
  const [first, second] = [Buffer.from(a), Buffer.from(b)];
  return first.length === second.length && timingSafeEqual(first, second);
}
