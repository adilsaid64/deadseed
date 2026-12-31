import { randomBytes, randomInt } from "node:crypto";
import type { Lobby } from "./LobbyStore.ts";

/** No 0, O, 1, I or L, which are easy to mix up when read aloud. */
const CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 5;

/** A lobby with a code and a secret of its own, whose match hasn't been asked for yet. */
export function newLobby(place: number): Lobby {
  const letters = Array.from({ length: CODE_LENGTH }, () =>
    CODE_LETTERS.charAt(randomInt(CODE_LETTERS.length)),
  );
  return {
    code: letters.join(""),
    ticketSecret: randomBytes(32).toString("base64url"),
    place,
    askedAt: Date.now(),
  };
}
