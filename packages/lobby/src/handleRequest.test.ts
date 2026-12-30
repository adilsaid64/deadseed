import type { PlayerStore } from "@deadseed/players";
import { expect, test, vi } from "vitest";
import { handleRequest } from "./handleRequest.ts";
import type { LobbyService } from "./LobbyService.ts";

function services() {
  const names = new Map<string, string>();
  const stats = { matches: 0, kills: 0, deaths: 0, secondsAlive: 0, bestScore: 0 };
  const players: PlayerStore = {
    find: async (account) => {
      const name = names.get(account);
      return name ? { name, stats } : { stats };
    },
    setName: async (account, name) => void names.set(account, name),
    saveScore: async () => {},
    addStats: async () => {},
  };
  const join = vi.fn(async () => ({ status: "not-found" }));
  return { join, players, lobby: { join } as unknown as LobbyService };
}

const at = (path: string, method = "GET", body: string | null = null): Request =>
  new Request(`https://lobby/api/${path}`, { method, body });

test("a name is tidied and saved for whoever asked, and goes into their matches", async () => {
  const { join, ...rest } = services();
  await handleRequest(at("lobbies/ABCDE/join", "POST"), rest, "ann");
  expect(join).toHaveBeenLastCalledWith("ABCDE", { account: "ann", name: "Survivor" });

  const renamed = at("player", "PUT", JSON.stringify({ name: "  Mad   Max " }));
  expect(await (await handleRequest(renamed, rest, "ann")).json()).toEqual({
    status: "saved",
    name: "Mad Max",
  });
  expect(await (await handleRequest(at("player"), rest, "ann")).json()).toMatchObject({
    name: "Mad Max",
  });
  expect(await (await handleRequest(at("player"), rest, "bob")).json()).not.toHaveProperty("name");
  await handleRequest(at("lobbies/ABCDE/join", "POST"), rest, "ann");
  expect(join).toHaveBeenLastCalledWith("ABCDE", { account: "ann", name: "Mad Max" });
});

test("bad names are refused, and change nothing", async () => {
  const { join, ...rest } = services();
  for (const body of ['{"name":"<b>"}', "{}", "null", "not json", null]) {
    const response = await handleRequest(at("player", "PUT", body), rest, "ann");
    expect(await response.json(), String(body)).toEqual({ status: "not-allowed" });
  }
  expect((await rest.players.find("ann")).name).toBeUndefined();
});
