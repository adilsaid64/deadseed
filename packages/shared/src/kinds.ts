/**
 * Everything here is sent as a number. What each one can do is in the tuning, here and on the server.
 * Adding one here without filling those in is an error, so nothing gets forgotten.
 */

export const Gun = { Pistol: 0 } as const;
export type Gun = (typeof Gun)[keyof typeof Gun];

export const ZombieKind = { Walker: 0 } as const;
export type ZombieKind = (typeof ZombieKind)[keyof typeof ZombieKind];

/** What state someone is in, whether a person or a zombie. */
export const Condition = { Up: 0, Dead: 1 } as const;
export type Condition = (typeof Condition)[keyof typeof Condition];
