import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

interface TicketContents {
  readonly id: string;
  readonly expiresAt: number;
}

const TICKET_LIFE_MS = 30_000;

/** Made by the lobby service. Proves to the match that someone was let in. */
export function signTicket(secret: string, now = Date.now()): string {
  const contents: TicketContents = { id: randomUUID(), expiresAt: now + TICKET_LIFE_MS };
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

  accept(ticket: unknown, now = Date.now()): boolean {
    if (typeof ticket !== "string") return false;
    const [body, signature] = ticket.split(".");
    if (!body || !signature || !isSame(signature, signatureOf(this.#secret, body))) return false;

    const contents = JSON.parse(Buffer.from(body, "base64url").toString()) as TicketContents;
    this.#forgetExpired(now);
    if (contents.expiresAt < now || this.#used.has(contents.id)) return false;
    this.#used.set(contents.id, contents.expiresAt);
    return true;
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
