import { tuning } from "@deadseed/shared";
import { Ask, type MemberState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { coatColour } from "../art/people/look.ts";
import { squadName } from "../match/names.ts";
import type { MatchConnection } from "../online/connect.ts";
import { findPlayingSelf, findSelf } from "../online/self.ts";
import { find } from "../page.ts";

const { squads, squadSize } = tuning.match;
/** Well within how long AWS waits, even on a phone that slows down pages it isn't showing. */
const KEEP_AWAKE_MS = 30_000;

/** Where everyone gathers and picks squads, until the host starts the match. */
export class WaitingRoom {
  readonly #page = find("waiting-room", HTMLElement);
  readonly #code = find("waiting-code", HTMLElement);
  readonly #squads = find("squads", HTMLElement);
  readonly #start = find("start", HTMLButtonElement);
  readonly #status = find("waiting-status", HTMLElement);
  readonly #leave = find("leave", HTMLButtonElement);
  #room: MatchConnection | undefined;
  #stopWatching = (): void => {};

  constructor() {
    this.#start.addEventListener("click", () => this.#room?.send(Ask.Start));
    this.#leave.addEventListener("click", () => void this.#room?.leave());
  }

  /** Calls back once you are out in the world. */
  show(code: string, room: MatchConnection, onStart: () => void): void {
    this.#room = room;
    this.#page.hidden = false;
    this.#code.textContent = code;
    const draw = (): void => this.#draw(room);
    const update = (): void => {
      if (!findPlayingSelf(room)) {
        draw();
        return;
      }
      this.hide();
      onStart();
    };
    const warn = (): void => {
      this.#status.textContent = "Connection lost. Reconnecting…";
    };
    room.onStateChange(update);
    room.onDrop(warn);
    room.onReconnect(draw);
    const awake = window.setInterval(() => room.send(Ask.KeepAwake), KEEP_AWAKE_MS);
    this.#stopWatching = () => {
      window.clearInterval(awake);
      room.onStateChange.remove(update);
      room.onDrop.remove(warn);
      room.onReconnect.remove(draw);
    };
    draw();
  }

  hide(): void {
    this.#page.hidden = true;
    this.#stopWatching();
    this.#room = undefined;
  }

  #draw(room: MatchConnection): void {
    const self = findSelf(room);
    if (!self) return;
    const { host, roster } = room.state;
    const members = [...roster.values()];
    this.#squads.replaceChildren(
      ...Array.from({ length: squads }, (_, squad) =>
        this.#card(
          squad,
          members.filter((member) => member.squad === squad),
          self.member,
        ),
      ),
    );
    const isHost = host === self.id;
    this.#start.hidden = !isHost;
    this.#status.textContent = isHost
      ? "Start whenever you like. People can still join after that."
      : `Waiting for ${roster.get(host)?.name ?? "the host"} to start the match…`;
  }

  #card(squad: number, members: readonly MemberState[], self: MemberState): HTMLElement {
    const card = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = squadName(squad);
    const names = document.createElement("ul");
    names.append(...members.map((member) => nameOf(member, member === self)));
    card.append(title, names);
    if (self.squad !== squad && members.length < squadSize) {
      const join = document.createElement("button");
      join.type = "button";
      join.textContent = "Join";
      join.setAttribute("aria-label", `Join ${squadName(squad).toLowerCase()}`);
      join.addEventListener("click", () => this.#room?.send(Ask.ChangeSquad, squad));
      card.append(join);
    }
    return card;
  }
}

/** With a dot in the colour of their coat, so you know who to look for. */
function nameOf({ coat, name }: MemberState, isYou: boolean): HTMLElement {
  const line = document.createElement("li");
  line.style.setProperty("--coat", css(coatColour(coat)));
  line.textContent = isYou ? `${name} (you)` : name;
  return line;
}
