import { type GameMap, slide, TICKS_PER_SECOND } from "@deadseed/shared";
import { horde } from "../tuning.ts";
import { distanceBetween, type Zombie } from "./Zombie.ts";

/** Pushes apart any that overlap, so a crowd looks like a crowd. */
export function spreadOut(zombies: readonly Zombie[], map: GameMap): void {
  zombies.forEach((one, index) => {
    for (const other of zombies.slice(index + 1)) {
      const space = (one.hitRadius + other.hitRadius) * horde.personalSpace;
      const distance = distanceBetween(one.state, other.state);
      if (distance >= space) continue;
      // Two in exactly the same place still need a direction to go.
      const across = distance === 0 ? 1 : (other.state.x - one.state.x) / distance;
      const down = distance === 0 ? 0 : (other.state.y - one.state.y) / distance;
      const jostle = Math.min((space - distance) / 2, horde.jostlePerSecond / TICKS_PER_SECOND);
      const push = jostle + Math.max(0, (space * horde.squeezesTo - distance) / 2);
      const share = weightOf(other) / (weightOf(one) + weightOf(other));
      slide(one.state, -across * push * share, -down * push * share, map);
      slide(other.state, across * push * (1 - share), down * push * (1 - share), map);
    }
  });
}

/** Big ones shove small ones aside, or they would never get through a crowd to a door. */
function weightOf({ hitRadius }: Zombie): number {
  return hitRadius ** 3;
}
