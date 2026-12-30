/** What someone has done since their stats were last saved. */
export interface Tally {
  kills: number;
  deaths: number;
  ticksAlive: number;
}

export function newTally(): Tally {
  return { kills: 0, deaths: 0, ticksAlive: 0 };
}
