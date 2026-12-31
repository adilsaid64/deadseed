import type { GameMap, Point } from "@deadseed/shared";
import type { BaseState, MatchState } from "@deadseed/shared/messages";
import { css } from "../art/colour.ts";
import { squadColour } from "../art/squads.ts";
import { find, write } from "../page.ts";
import type { Danger } from "./Dangers.ts";
import { keepInside, type Oval } from "./oval.ts";
import { type Destination, whereToGo } from "./whereToGo.ts";

/**
 * How far down the tip must point for the words to move above it, and to move back. They differ so
 * that the words never flicker.
 */
const POINTS_DOWN = { from: 0.5, until: 0.2 };

/** Floats this far above the place itself, so that you can still see it. */
const ABOVE = 44;

const CAPTIONS: Readonly<Record<Destination["purpose"], string>> = {
  protect: "Protect",
  defend: "Defend",
  save: "Losing base",
  capture: "Capture",
};

interface Settings {
  readonly map: GameMap;
  readonly squad: number;
  readonly bases: MatchState["bases"];
  /** Where a place in the world is on the page. */
  readonly onPage: (place: Point) => Point;
}

interface Now {
  readonly you: Point;
  /** The base that you are in. */
  readonly inside: BaseState | undefined;
  readonly dangers: readonly Danger[];
}

/** Arrows to the bases that you should protect or capture, at the edge if they are out of view. */
export class Waypoints {
  /** Its shape is in the styles, which know what else is on the screen. */
  readonly #area = find("waypoints", HTMLElement);
  readonly #settings: Settings;
  /** By building. A base never needs more than one. */
  readonly #arrows: ReadonlyMap<number, Arrow>;
  #lastCapture: number | undefined;

  constructor(settings: Settings) {
    this.#settings = settings;
    this.#arrows = new Map([...settings.bases].map(({ building }) => [building, new Arrow()]));
    this.#area.replaceChildren(...[...this.#arrows.values()].map(({ element }) => element));
  }

  draw({ you, inside, dangers }: Now): void {
    const { map, squad, bases, onPage } = this.#settings;
    const destinations = whereToGo({
      map,
      you,
      squad,
      bases,
      inside: inside?.building,
      dangers,
      lastCapture: this.#lastCapture,
    });
    const capture = destinations.find(({ purpose }) => purpose === "capture");
    this.#lastCapture = capture?.building;

    const {
      offsetLeft: left,
      offsetTop: top,
      offsetWidth: width,
      offsetHeight: height,
    } = this.#area;
    for (const { building, holder } of bases) {
      const arrow = this.#arrows.get(building);
      const destination = destinations.find((each) => each.building === building);
      if (!destination) arrow?.hide();
      else {
        const colour = css(squadColour(holder, squad));
        arrow?.show(destination, onPage(destination.at), { left, top, width, height }, colour);
      }
    }
  }
}

class Arrow {
  readonly element: HTMLElement;
  readonly #caption: HTMLElement;

  constructor() {
    const { content } = find("waypoint", HTMLTemplateElement);
    const element = content.firstElementChild?.cloneNode(true);
    const caption = element instanceof HTMLElement && element.querySelector("span");
    if (!caption) throw new Error("The page has no arrow to copy");
    this.element = element;
    this.#caption = caption;
  }

  hide(): void {
    this.element.hidden = true;
  }

  show({ purpose, secondsLeft }: Destination, place: Point, area: Oval, colour: string): void {
    const { x, y } = keepInside(area, { x: place.x, y: place.y - ABOVE });
    const turn = Math.atan2(place.y - y, place.x - x);
    const { classList, dataset, style } = this.element;
    this.element.hidden = false;
    dataset.purpose = purpose;
    const { from, until } = POINTS_DOWN;
    const wasDown = classList.contains("points-down");
    classList.toggle("points-down", Math.sin(turn) > (wasDown ? until : from));
    style.translate = `${x - area.left}px ${y - area.top}px`;
    style.setProperty("--turn", `${turn}rad`);
    style.setProperty("--holder", colour);
    // Once a base is under attack, when more will come matters less.
    const countdown = purpose === "protect" && secondsLeft > 0 ? ` ${secondsLeft}` : "";
    write(this.#caption, CAPTIONS[purpose] + countdown);
  }
}
