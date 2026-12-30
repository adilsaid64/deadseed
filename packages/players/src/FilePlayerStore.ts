import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PlayerProfile, PlayerStats } from "@deadseed/shared/lobby";
import { type PlayerStore, profileFrom } from "./PlayerStore.ts";

/** Matches on this machine are separate programs from the lobby, so they meet here. */
const LOCAL_FOLDER = join(tmpdir(), "deadseed-players");

/** For playing on your own machine. Holds one file for each player. */
export class FilePlayerStore implements PlayerStore {
  readonly #folder: string;

  constructor(folder = LOCAL_FOLDER) {
    this.#folder = folder;
    mkdirSync(folder, { recursive: true });
  }

  async find(account: string): Promise<PlayerProfile> {
    return this.#read(account);
  }

  async setName(account: string, name: string): Promise<void> {
    this.#write(account, { ...this.#read(account), name });
  }

  async addStats(account: string, gained: PlayerStats): Promise<void> {
    const { stats, ...profile } = this.#read(account);
    this.#write(account, {
      ...profile,
      stats: {
        matches: stats.matches + gained.matches,
        kills: stats.kills + gained.kills,
        deaths: stats.deaths + gained.deaths,
        secondsAlive: stats.secondsAlive + gained.secondsAlive,
      },
    });
  }

  #read(account: string): PlayerProfile {
    const file = this.#fileFor(account);
    if (!existsSync(file)) return profileFrom();
    return JSON.parse(readFileSync(file, "utf8")) as PlayerProfile;
  }

  #write(account: string, profile: PlayerProfile): void {
    writeFileSync(this.#fileFor(account), JSON.stringify(profile));
  }

  /** Browsers make up their own account here, so it is never used as a path. */
  #fileFor(account: string): string {
    return join(this.#folder, `${createHash("sha256").update(account).digest("hex")}.json`);
  }
}
