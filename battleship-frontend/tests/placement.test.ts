import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildPlacementPreview } from "../app/lib/fleet";
import {
  completedFleet,
  missingShips,
  placementPreview,
  placementReducer,
  shipAt,
  startPlacement,
  type PlacementAction,
  type PlacementState,
} from "../app/lib/placement";
import { FLEET } from "../app/lib/types";

const run = (state: PlacementState, ...actions: PlacementAction[]) => actions.reduce(placementReducer, state);
const press = (cell: string): PlacementAction => ({ type: "press", cell });
const point = (cell: string): PlacementAction => ({ type: "point", cell });
const empty = () => startPlacement(FLEET);

test("ships are placed from the longest and the next one is ready in hand", () => {
  let state = run(empty(), press("A1"));
  assert.deepEqual(shipAt(state, "A4")?.key, "battleship_1");
  assert.equal(state.held?.ship.key, "cruiser_1");
  state = run(state, { type: "rotate" }, press("C1"));
  assert.deepEqual(shipAt(state, "E1")?.cells, ["C1", "D1", "E1"]);
  // The orientation stays for the next ship.
  assert.equal(state.held?.orientation, "V");
  assert.equal(missingShips(state).length, 8);
});

test("a spot that does not fit is shown with its reason and places nothing", () => {
  const state = run(empty(), press("A1"), press("B2"));
  assert.equal(state.fleet.length, 1);
  assert.deepEqual(placementPreview(state), {
    cells: ["B2", "B3", "B4"], valid: false, message: "Los barcos no pueden tocarse.",
  });
});

test("touching a placed ship lifts it by that square, and it can go back", () => {
  const start = run(empty(), press("C3"));
  const lifted = run(start, press("C5"));
  assert.equal(shipAt(lifted, "C3"), null);
  assert.equal(lifted.held?.grab, 2);
  // Nothing jumps: the preview is drawn where the ship was.
  assert.deepEqual(placementPreview(lifted)?.cells, ["C3", "C4", "C5", "C6"]);
  assert.deepEqual(shipAt(run(lifted, point("E6"), press("E6")), "E4")?.cells, ["E4", "E5", "E6", "E7"]);
  assert.deepEqual(shipAt(run(lifted, { type: "release" }), "C3")?.cells, ["C3", "C4", "C5", "C6"]);
  // Lifting another ship, or choosing one from the list, puts the first back.
  const two = run(start, press("G1"), press("C3"), press("G1"));
  assert.equal(shipAt(two, "C3")?.key, "battleship_1");
  assert.equal(two.held?.ship.key, "cruiser_1");
  const chosen = run(lifted, { type: "choose", key: "boat_2" });
  assert.equal(shipAt(chosen, "C3")?.key, "battleship_1");
  assert.equal(chosen.held?.ship.key, "boat_2");
});

test("on a phone: touch a ship, turn it, and touch the preview to leave it there", () => {
  const turned = run(empty(), press("C3"), press("C4"), { type: "rotate" });
  assert.deepEqual(placementPreview(turned)?.cells, ["B4", "C4", "D4", "E4"]);
  const placed = run(turned, press("E4"));
  assert.deepEqual(shipAt(placed, "C4")?.cells, ["B4", "C4", "D4", "E4"]);
  assert.equal(shipAt(placed, "C4")?.orientation, "V");
  // Turning a ship that was already placed does not change the ones to come.
  assert.equal(placed.held?.orientation, "H");
});

test("with the whole fleet placed an empty cell does nothing", () => {
  const full = run(empty(), { type: "random" });
  assert.equal(missingShips(full).length, 0);
  assert.equal(full.held, null);
  const water = "ABCDEFGHIJ".split("").flatMap((row) => Array.from({ length: 10 }, (_, col) => `${row}${col + 1}`))
    .find((cell) => !shipAt(full, cell))!;
  assert.equal(run(full, press(water)), full);
  // R over a placed ship lifts it already turned.
  const [ship] = full.fleet;
  const turned = run(full, point(ship.cells[1]), { type: "rotate" });
  assert.equal(turned.held?.ship.key, ship.key);
  assert.notEqual(turned.held?.orientation, ship.orientation);
});

test("when time runs out the missing ships are added around the ones already placed", () => {
  for (let round = 0; round < 40; round += 1) {
    const state = run(empty(), press("A1"), press("C1"), press("A2"));
    const fleet = completedFleet(state);
    assert.equal(fleet.length, FLEET.length);
    assert.deepEqual(fleet.find((ship) => ship.key === "battleship_1")?.cells, ["A1", "A2", "A3", "A4"]);
    assert.deepEqual(fleet.find((ship) => ship.key === "cruiser_1")?.cells, ["C1", "C2", "C3"]);
    for (const ship of fleet) {
      assert.ok(buildPlacementPreview(ship, ship.cells[0], ship.orientation, fleet).valid);
    }
  }
});
