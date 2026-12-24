import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  buildPlacementPreview,
  CELLS,
  fleetToCells,
  fleetTypes,
  hullSection,
  neighbors,
  placementStart,
  randomFleet,
  shipName,
  shipWithArticle,
} from "../app/lib/fleet";
import { FLEET, type ShipPlacement } from "../app/lib/types";

const [battleship, cruiser] = FLEET;

test("generated fleets obey the same placement constraints as table play", () => {
  for (let game = 0; game < 200; game += 1) {
    const fleet = randomFleet();
    assert.deepEqual(fleet.map((ship) => ship.key), FLEET.map((ship) => ship.key));
    assert.equal(Object.keys(fleetToCells(fleet)).length, FLEET.reduce((sum, ship) => sum + ship.size, 0));
    for (const ship of fleet) {
      const preview = buildPlacementPreview(ship, ship.cells[0], ship.orientation, fleet);
      assert.equal(preview.valid, true);
      assert.deepEqual(preview.cells, ship.cells);
    }
  }
});

test("a placement that does not fit says why", () => {
  const placed: ShipPlacement = { ...cruiser, orientation: "H", cells: ["C3", "C4", "C5"] };
  const reason = (cell: string, orientation: "H" | "V") => buildPlacementPreview(battleship, cell, orientation, [placed]).message;
  assert.equal(reason("A5", "V"), "Se encima con otro barco.");
  assert.equal(reason("D6", "V"), "Los barcos no pueden tocarse.");
  assert.equal(reason("D1", "H"), "Los barcos no pueden tocarse.");
  assert.equal(reason("A8", "H"), "Se sale del tablero.");
  assert.equal(reason("E1", "H"), null);
  // The ship being moved does not collide with itself.
  assert.equal(buildPlacementPreview(cruiser, "C4", "H", [placed]).message, null);
});

test("a ship is held by the square that was touched and stays inside the board", () => {
  assert.equal(placementStart(4, "C5", "H"), "C5");
  assert.equal(placementStart(4, "C5", "H", 2), "C3");
  assert.equal(placementStart(4, "C10", "H"), "C7");
  assert.equal(placementStart(4, "J5", "V"), "G5");
  assert.equal(placementStart(3, "A1", "V", 2), "A1");
  assert.equal(placementStart(1, "J10", "H", 3), "J10");
  assert.equal(placementStart(4, "K1", "H"), null);
  for (const cell of CELLS) {
    for (const orientation of ["H", "V"] as const) {
      const preview = buildPlacementPreview(battleship, placementStart(4, cell, orientation)!, orientation, []);
      assert.ok(preview.valid && preview.cells.includes(cell));
    }
  }
});

test("ships are named for people and grouped by kind", () => {
  assert.equal(shipName("cruiser_2"), "Crucero 2");
  assert.equal(shipWithArticle("boat_3"), "la Lancha 3");
  assert.equal(shipWithArticle("battleship_1"), "el Acorazado");
  assert.deepEqual(fleetTypes().map((type) => [type.name, type.size, type.ships.length]), [
    ["Acorazado", 4, 1],
    ["Cruceros", 3, 2],
    ["Destructores", 2, 3],
    ["Lanchas", 1, 4],
  ]);
});

test("each square of a ship knows which part of the hull it draws", () => {
  const parts = (...cells: string[]) => cells.map((cell) => {
    const { axis, bow, stern } = hullSection(cell, (other) => cells.includes(other));
    return [cell, axis, bow && "bow", stern && "stern"].filter(Boolean).join(" ");
  });
  assert.deepEqual(parts("B2", "B3", "B4"), ["B2 h bow", "B3 h", "B4 h stern"]);
  assert.deepEqual(parts("I10", "J10"), ["I10 v bow", "J10 v stern"]);
  assert.deepEqual(parts("A1"), ["A1 h bow stern"]);
});

test("neighbours stay inside the board", () => {
  assert.deepEqual([...neighbors("A1")], ["A2", "B1", "B2"]);
  assert.equal(neighbors("E5").length, 8);
  assert.equal(neighbors("J10").length, 3);
});
