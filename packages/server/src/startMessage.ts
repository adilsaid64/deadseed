/** Given to a server when its match starts. AWS allows up to 4,096 characters. */
export interface StartMessage {
  /** Shared with the lobby service only, to check tickets. */
  readonly ticketSecret: string;
}

export function readStartMessage(text: string): StartMessage {
  const message: unknown = JSON.parse(text);
  if (
    typeof message === "object" &&
    message !== null &&
    "ticketSecret" in message &&
    typeof message.ticketSecret === "string" &&
    message.ticketSecret.length >= 32
  ) {
    return { ticketSecret: message.ticketSecret };
  }
  throw new Error("The start message needs a ticketSecret of at least 32 characters");
}
