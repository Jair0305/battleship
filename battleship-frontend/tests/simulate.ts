import { strict as assert } from "node:assert";
import { chooseTarget, resolveShot, sunkCount, type PracticeLevel, type Shots } from "../app/lib/practice";
import type { ShipPlacement } from "../app/lib/types";

export const LEVELS: PracticeLevel[] = ["cadete", "capitan", "almirante"];

/** Same games on every run: a failure can be repeated. */
export function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shots one level needs to sink a whole fleet on its own. */
export function shotsToSink(
  fleet: ShipPlacement[],
  level: PracticeLevel,
  random: () => number,
  onShot?: (shots: Shots, cell: string) => void,
) {
  let shots: Shots = {};
  let count = 0;
  while (sunkCount(fleet, shots) < fleet.length) {
    const cell = chooseTarget(shots, level, random);
    assert.ok(cell && !shots[cell], `${level} repeated ${cell}`);
    onShot?.(shots, cell);
    shots = resolveShot(fleet, shots, cell).shots;
    count += 1;
  }
  return count;
}
