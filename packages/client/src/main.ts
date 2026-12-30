import "./online/subprotocols.ts";

import { Game, Scale, WEBGL } from "phaser";
import { Hud } from "./match/Hud.ts";
import { MatchScene, type MatchSceneData } from "./match/MatchScene.ts";
import { connectToMatch, type MatchConnection } from "./online/connect.ts";
import { createLobby, LobbyProblem } from "./online/lobby.ts";
import { find } from "./page.ts";
import { palette } from "./palette.ts";

const menu = find("menu", HTMLElement);
const joinForm = find("join", HTMLFormElement);
const codeBox = find("code", HTMLInputElement);
const createButton = find("create", HTMLButtonElement);
const message = find("message", HTMLElement);
const minimap = find("minimap", HTMLCanvasElement);
const hud = new Hud();

let game: Game | undefined;

async function play(getCode: () => Promise<string>): Promise<void> {
  menu.inert = true;
  message.textContent = "Getting your match ready…";
  try {
    const code = await getCode();
    showMatch(code, await connectToMatch(code));
  } catch (error) {
    if (!(error instanceof LobbyProblem)) console.error(error);
    message.textContent =
      error instanceof LobbyProblem ? error.message : "Couldn't join that match. Try again.";
  } finally {
    menu.inert = false;
  }
}

function showMatch(code: string, room: MatchConnection): void {
  menu.hidden = true;
  message.textContent = "";
  history.replaceState(null, "", `#${code}`);

  hud.show(code, room);
  room.onLeave(() => showMenu("You left the match, or it ended."));

  game = new Game({
    type: WEBGL,
    parent: "game",
    backgroundColor: palette.offMap,
    scale: { mode: Scale.RESIZE, width: "100%", height: "100%" },
    // Smoothing pretends slow frames were quick ones, which made slow computers turn slowly.
    fps: { smoothStep: false },
    banner: false,
    audio: { noAudio: true },
  });
  game.scene.add("match", MatchScene, true, { room, minimap } satisfies MatchSceneData);
}

function showMenu(text: string): void {
  game?.destroy(true);
  game = undefined;
  hud.hide();
  menu.hidden = false;
  message.textContent = text;
}

createButton.addEventListener("click", () => void play(createLobby));
joinForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void play(async () => codeBox.value.trim().toUpperCase());
});

// A shared link has the code after a #.
codeBox.value = decodeURIComponent(location.hash.slice(1));
