import "./online/subprotocols.ts";

import { CloseReason } from "@deadseed/shared/messages";
import type { Game } from "phaser";
import { Hud } from "./match/Hud.ts";
import { MatchScene } from "./match/MatchScene.ts";
import { Menu } from "./menu/Menu.ts";
import { WaitingRoom } from "./menu/WaitingRoom.ts";
import type { MatchConnection } from "./online/connect.ts";
import { findPlayingSelf } from "./online/self.ts";
import { find } from "./page.ts";
import { openScene } from "./scene/openScene.ts";
import { showTabIcon } from "./tabIcon.ts";

const minimap = find("minimap", HTMLCanvasElement);
const hud = new Hud();
const waitingRoom = new WaitingRoom();
const menu = new Menu(enter);
let game: Game | undefined;

const farewells: Readonly<Record<number, string>> = {
  [CloseReason.PlayingElsewhere]: "You carried on playing somewhere else.",
};

function enter(code: string, room: MatchConnection): void {
  menu.hide();
  history.replaceState(null, "", `#${code}`);
  room.onLeave((reason) => showMenu(farewells[reason] ?? "You left the match, or it ended."));
  const play = (): void => showMatch(code, room);
  if (findPlayingSelf(room)) play();
  else waitingRoom.show(code, room, play);
}

function showMatch(code: string, room: MatchConnection): void {
  hud.show(code, room);
  game = openScene(MatchScene, { room, minimap });
}

function showMenu(message: string): void {
  game?.destroy(true);
  game = undefined;
  waitingRoom.hide();
  hud.hide();
  void menu.reopen(message);
}

showTabIcon();
void menu.open();
