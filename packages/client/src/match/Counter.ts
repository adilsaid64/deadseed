/** Notices when a count sent by the server has moved on. */
export class Counter {
  #last: number;

  constructor(start: number) {
    this.#last = start;
  }

  hasMoved(now: number): boolean {
    const hasMoved = now !== this.#last;
    this.#last = now;
    return hasMoved;
  }
}
