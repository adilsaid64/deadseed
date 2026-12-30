import "./online/subprotocols.ts";

import { CloseReason } from "@deadseed/shared/messages";
import type { Game } from "phaser";
import { Hud } from "./match/Hud.ts";
import { MatchScene } from "./match/MatchScene.ts";
import { Menu } from "./menu/Menu.ts";
import type { MatchConnection } from "./online/connect.ts";
import { find } from "./page.ts";
import { openScene } from "./scene/openScene.ts";

const minimap = find("minimap", HTMLCanvasElement);
const hud = new Hud();
const menu = new Menu(showMatch);
let game: Game | undefined;

const farewells: Readonly<Record<number, string>> = {
  [CloseReason.PlayingElsewhere]: "You carried on playing somewhere else.",
};

function showMatch(code: string, room: MatchConnection): void {
  menu.hide();
  history.replaceState(null, "", `#${code}`);
  hud.show(code, room);
  room.onLeave((reason) => showMenu(farewells[reason] ?? "You left the match, or it ended."));
  game = openScene(MatchScene, { room, minimap });
}

function showMenu(message: string): void {
  game?.destroy(true);
  game = undefined;
  hud.hide();
  void menu.reopen(message);
}

void menu.open();
