/** Where the lobby asks a match if it can send anyone there. */
export const VACANCY_PATH = "/vacancy";

export interface Vacancy {
  /** Whether there is room, and enough of the match left to be worth joining. */
  readonly isOpen: boolean;
  readonly players: number;
}
