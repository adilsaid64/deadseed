import "./online/subprotocols.ts";

import { Game, Scale, WEBGL } from "phaser";
import { MatchScene, type MatchSceneData } from "./match/MatchScene.ts";
import { connectToMatch, type MatchConnection } from "./online/connect.ts";
import { createLobby, LobbyProblem } from "./online/lobby.ts";
import { palette } from "./palette.ts";

function find<T extends HTMLElement>(id: string, kind: new () => T): T {
  const element = document.getElementById(id);
  if (element instanceof kind) return element;
  throw new Error(`The page has no ${id}`);
}

const menu = find("menu", HTMLElement);
const joinForm = find("join", HTMLFormElement);
const codeBox = find("code", HTMLInputElement);
const createButton = find("create", HTMLButtonElement);
const message = find("message", HTMLElement);
const hud = find("hud", HTMLElement);
const shownCode = find("shown-code", HTMLElement);
const playerCount = find("player-count", HTMLElement);
const connection = find("connection", HTMLElement);
const minimap = find("minimap", HTMLCanvasElement);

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
  hud.hidden = false;
  message.textContent = "";
  shownCode.textContent = code;
  history.replaceState(null, "", `#${code}`);

  const showCount = (): void => {
    const count = room.state.playerCount;
    playerCount.textContent = count === 1 ? "Just you so far" : `${count} players here`;
  };
  showCount();
  room.onStateChange(showCount);
  room.onDrop(() => {
    connection.textContent = "Connection lost. Reconnecting…";
  });
  room.onReconnect(() => {
    connection.textContent = "";
  });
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
  connection.textContent = "";
  hud.hidden = true;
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
