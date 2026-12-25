import { test } from "node:test";
import { strict as assert } from "node:assert";
import { randomFleet } from "../app/lib/fleet";
import { FLEET } from "../app/lib/types";
import { LEVELS, seeded, shotsToSink } from "./simulate";

const GAMES = 250;

test("Almirante needs fewer shots than Capitán, and Capitán fewer than Cadete", (context) => {
  const average = Object.fromEntries(LEVELS.map((level) => {
    let shots = 0;
    for (let round = 0; round < GAMES; round += 1) {
      // Every level faces the same fleets.
      shots += shotsToSink(randomFleet(FLEET, seeded(round)), level, seeded(50_000 + round));
    }
    return [level, shots / GAMES];
  }));
  context.diagnostic(`tiros promedio en ${GAMES} partidas: ${LEVELS.map((level) => `${level} ${average[level].toFixed(1)}`).join(", ")}`);
  assert.ok(average.almirante < average.capitan - 1, `almirante ${average.almirante}, capitan ${average.capitan}`);
  assert.ok(average.capitan < average.cadete - 10, `capitan ${average.capitan}, cadete ${average.cadete}`);
});
