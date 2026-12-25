import { test } from "node:test";
import { strict as assert } from "node:assert";
import { CELLS, neighbors, parseCell, randomFleet } from "../app/lib/fleet";
import { chooseTarget, cpuShot, playerShot, resignPractice, resolveShot, startPractice, sunkCount, type Shots } from "../app/lib/practice";
import { FLEET, type ShipPlacement } from "../app/lib/types";
import { LEVELS, seeded, shotsToSink } from "./simulate";

test("hits keep the turn, sinking marks the entire ship, and repeats are ignored", () => {
  const initial = startPractice("cadete");
  let game = initial;
  for (const ship of game.opponent) {
    for (const cell of ship.cells) {
      game = playerShot(game, cell);
      assert.equal(playerShot(game, cell), game);
    }
    assert.ok(ship.cells.every((cell) => game.sent[cell] === "SUNK"));
    assert.equal(game.history.at(-1)?.ship, ship.key);
  }
  assert.deepEqual(initial.sent, {});
  assert.deepEqual(game.received, {});
  assert.equal(game.winner, "player");
  assert.equal(sunkCount(game.opponent, game.sent), FLEET.length);
  assert.equal(playerShot(game, "A1"), game);
  assert.equal(cpuShot(game), game);
});

test("a sunk ship is surrounded by water, as on the server", () => {
  for (let round = 0; round < 40; round += 1) {
    const fleet = randomFleet(FLEET, seeded(round));
    const occupied = new Set(fleet.flatMap((ship) => ship.cells));
    for (const ship of fleet) {
      let shots: Shots = {};
      for (const cell of ship.cells) shots = resolveShot(fleet, shots, cell).shots;
      const ring = new Set(ship.cells.flatMap((cell) => [...neighbors(cell)]).filter((cell) => !ship.cells.includes(cell)));
      for (const cell of CELLS) {
        assert.equal(shots[cell], ship.cells.includes(cell) ? "SUNK" : ring.has(cell) ? "MISS" : undefined);
        if (shots[cell] === "MISS") assert.ok(!occupied.has(cell));
      }
    }
  }
  // Water already shot, or another open hit, keeps its own result.
  const [boat] = randomFleet();
  const lone: ShipPlacement = { ...boat, key: "boat_1", name: "Lancha 1", size: 1, orientation: "H", cells: ["A1"] };
  assert.deepEqual(resolveShot([lone], { B2: "MISS" }, "A1").shots, { A1: "SUNK", A2: "MISS", B1: "MISS", B2: "MISS" });
});

test("a miss passes the turn and nobody shoots out of turn", () => {
  let game = startPractice("cadete");
  const water = CELLS.find((cell) => !game.opponent.some((ship) => ship.cells.includes(cell)))!;
  assert.equal(cpuShot(game), game);
  game = playerShot(game, water);
  assert.equal(game.turn, "cpu");
  const blocked = CELLS.find((cell) => !game.sent[cell])!;
  assert.equal(playerShot(game, blocked), game);
  while (game.turn === "cpu" && !game.winner) game = cpuShot(game);
  assert.equal(game.history.at(-1)?.result, "MISS");
  assert.equal(game.turn, "player");
});

test("giving up hands the match to the computer", () => {
  const game = resignPractice(startPractice("capitan"));
  assert.equal(game.winner, "cpu");
  assert.equal(game.resigned, true);
  assert.equal(resignPractice(game), game);
});

test("Capitán looks around a hit and then follows the line", () => {
  for (let round = 0; round < 60; round += 1) {
    const random = seeded(round);
    assert.ok(["C3", "E3", "D2", "D4"].includes(chooseTarget({ D3: "HIT" }, "capitan", random)!));
    assert.ok(["D2", "D5"].includes(chooseTarget({ D3: "HIT", D4: "HIT" }, "capitan", random)!));
    assert.equal(chooseTarget({ D3: "HIT", D4: "HIT", D2: "MISS" }, "capitan", random), "D5");
    assert.equal(chooseTarget({ B7: "HIT", C7: "HIT", D7: "HIT", E7: "MISS" }, "capitan", random), "A7");
    assert.equal(chooseTarget({ A1: "HIT", B1: "MISS" }, "capitan", random), "A2");
  }
});

test("Capitán and Almirante never shoot where no ship fits", () => {
  for (const level of ["capitan", "almirante"] as const) {
    for (let round = 0; round < 60; round += 1) {
      const random = seeded(1000 + round);
      shotsToSink(randomFleet(FLEET, random), level, random, (shots, cell) => {
        const at = parseCell(cell)!;
        for (const next of neighbors(cell)) {
          assert.notEqual(shots[next], "SUNK", `${level} shot ${cell}, beside a sunk ship`);
          const other = parseCell(next)!;
          if (other.row !== at.row && other.col !== at.col) {
            assert.notEqual(shots[next], "HIT", `${level} shot ${cell}, diagonal to a hit`);
          }
        }
      });
    }
  }
});

test("Almirante goes where most of the remaining ships still fit", () => {
  // Only the row A is unknown and only the four-square ship is left: its middle
  // squares belong to more placements than the ends.
  const shots: Shots = {};
  for (const cell of CELLS) if (!["A1", "A2", "A3", "A4", "A5"].includes(cell)) shots[cell] = "MISS";
  for (let round = 0; round < 20; round += 1) {
    assert.ok(["A2", "A3", "A4"].includes(chooseTarget(shots, "almirante", seeded(round))!));
  }
  // A hit with one way out leaves a single answer.
  assert.equal(chooseTarget({ A1: "HIT", B1: "MISS" }, "almirante", seeded(1)), "A2");
});

test("each level finishes a real match against a player who shoots in order", () => {
  for (const level of LEVELS) {
    let game = startPractice(level);
    while (!game.winner) {
      game = game.turn === "cpu" ? cpuShot(game) : playerShot(game, CELLS.find((cell) => !game.sent[cell])!);
    }
    const mine = game.history.filter((shot) => shot.by === "player").length;
    assert.ok(mine <= CELLS.length && game.history.length - mine <= CELLS.length);
    assert.equal(sunkCount(game.winner === "player" ? game.opponent : game.own, game.winner === "player" ? game.sent : game.received), FLEET.length);
  }
});
