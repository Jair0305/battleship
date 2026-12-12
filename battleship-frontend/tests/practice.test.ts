import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildPlacementPreview, cellFrom, fleetToCells, randomFleet } from "../app/lib/fleet";
import { chooseTarget, playTurn, startPractice, sunkCount } from "../app/lib/practice";
import { BOARD_SIZE, FLEET } from "../app/lib/types";

test("generated fleets obey the same placement constraints as table play", () => {
  for (let game = 0; game < 40; game++) {
    const fleet = randomFleet();
    assert.equal(fleet.length, FLEET.length);
    assert.equal(Object.keys(fleetToCells(fleet)).length, FLEET.reduce((sum, ship) => sum + ship.size, 0));
    for (const ship of fleet) {
      const preview = buildPlacementPreview(ship, ship.cells[0], ship.orientation, fleet);
      assert.equal(preview.valid, true);
      assert.deepEqual(preview.cells, ship.cells);
    }
  }
});

test("hits retain the turn, sinking marks the entire ship, and repeats are ignored", () => {
  const initial = startPractice("random");
  let game = initial;
  for (const ship of game.opponent) {
    for (const cell of ship.cells) {
      game = playTurn(game, cell);
      assert.equal(playTurn(game, cell), game);
    }
    assert.ok(ship.cells.every(cell => game.sent[cell] === "SUNK"));
  }
  assert.deepEqual(initial.sent, {});
  assert.deepEqual(game.received, {});
  assert.equal(game.winner, "player");
  assert.equal(sunkCount(game.opponent, game.sent), FLEET.length);
  assert.equal(playTurn(game, "A1"), game);
});

test("search uses only the shot record and follows an unresolved hit", () => {
  assert.equal(chooseTarget({ A1: "HIT", B1: "MISS" }, "search"), "A2");
});

test("both opponents finish, never repeat shots, and retain a bounded log", () => {
  for (const level of ["random", "search"] as const) {
    let game = startPractice(level);
    for (let i = 0; i < BOARD_SIZE ** 2 && !game.winner; i++) {
      const next = cellFrom(Math.floor(i / BOARD_SIZE), i % BOARD_SIZE)!;
      const before = game.received;
      game = playTurn(game, next);
      if (game.sent[next] === "MISS") assert.ok(Object.keys(game.received).length > Object.keys(before).length);
      assert.ok(game.log.length <= 12);
    }
    assert.ok(game.winner);
  }
});
