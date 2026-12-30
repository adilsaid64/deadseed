import "./online/subprotocols.ts";

import { Game, Scale, WEBGL } from "phaser";
import { Hud } from "./match/Hud.ts";
import { MatchScene, type MatchSceneData } from "./match/MatchScene.ts";
import { connectToMatch, type MatchConnection } from "./online/connect.ts";
import { createLobby, LobbyProblem } from "./online/lobby.ts";
import { signIn } from "./online/signIn.ts";
import { find } from "./page.ts";
import { palette } from "./palette.ts";

const menu = find("menu", HTMLElement);
const joinForm = find("join", HTMLFormElement);
const codeBox = find("code", HTMLInputElement);
const createButton = find("create", HTMLButtonElement);
const signInButton = find("sign-in", HTMLButtonElement);
const signOutButton = find("sign-out", HTMLButtonElement);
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
    // Being turned away can mean their sign-in ran out.
    await showWhatTheyCanDo();
  } finally {
    menu.inert = false;
  }
}

async function showWhatTheyCanDo(): Promise<void> {
  const isSignedIn = await signIn.isSignedIn();
  signInButton.hidden = isSignedIn;
  createButton.hidden = !isSignedIn;
  joinForm.hidden = !isSignedIn;
  signOutButton.hidden = !(signIn.isNeeded && isSignedIn);
}

/** Leaves for another page, unless it can't be reached. */
async function goTo(leave: () => Promise<void>): Promise<void> {
  try {
    await leave();
  } catch (error) {
    console.error(error);
    message.textContent = "Can't reach the sign-in page right now. Try again.";
  }
}

async function openMenu(): Promise<void> {
  try {
    await signIn.resume();
  } catch (error) {
    console.error(error);
    message.textContent = "Couldn't sign you in. Try again.";
  }
  // A shared link has the code after a #.
  codeBox.value = decodeURIComponent(location.hash.slice(1));
  await showWhatTheyCanDo();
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

signInButton.addEventListener("click", () => void goTo(signIn.start));
signOutButton.addEventListener("click", () => void goTo(signIn.end));

void openMenu();
