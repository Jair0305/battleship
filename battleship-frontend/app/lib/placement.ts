import { buildPlacementPreview, placementStart, randomFleet, type FleetShip, type PlacementPreview } from "./fleet";
import type { Orientation, ShipKey, ShipPlacement } from "./types";

/** The ship in hand: a new one, or one lifted from the board to move it. */
export type HeldShip = {
  ship: FleetShip;
  orientation: Orientation;
  /** Which of its squares is under the pointer. */
  grab: number;
  /** Where it was before being lifted. */
  origin: ShipPlacement | null;
};

export type PlacementState = {
  spec: FleetShip[];
  fleet: ShipPlacement[];
  held: HeldShip | null;
  /** Cell under the pointer, or with the keyboard focus. */
  cursor: string | null;
  /** Orientation for the next new ship. */
  orientation: Orientation;
};

export type PlacementAction =
  | { type: "point"; cell: string | null }
  | { type: "press"; cell: string }
  | { type: "choose"; key: ShipKey }
  | { type: "rotate" | "release" | "random" | "clear" };

export function startPlacement(spec: FleetShip[], fleet: ShipPlacement[] = []): PlacementState {
  return holdNext({ spec, fleet, held: null, cursor: null, orientation: "H" });
}

/** Ships that are not on the board, the one in hand included. */
export function missingShips(state: PlacementState) {
  return state.spec.filter((ship) => !state.fleet.some((placed) => placed.key === ship.key));
}

export function shipAt(state: PlacementState, cell: string | null) {
  return state.fleet.find((ship) => ship.cells.includes(cell ?? "")) ?? null;
}

/** Where the ship in hand would go. Over a placed ship there is none: that touch lifts it. */
export function placementPreview(state: PlacementState): PlacementPreview | null {
  const { held, cursor, fleet } = state;
  if (!held || !cursor || shipAt(state, cursor)) return null;
  const start = placementStart(held.ship.size, cursor, held.orientation, held.grab);
  return start ? buildPlacementPreview(held.ship, start, held.orientation, fleet) : null;
}

/** The whole fleet, filling at random whatever is still missing. */
export function completedFleet(state: PlacementState) {
  return randomFleet(state.spec, Math.random, putBack(state).fleet);
}

export function placementReducer(state: PlacementState, action: PlacementAction): PlacementState {
  switch (action.type) {
    case "point":
      return action.cell === state.cursor ? state : { ...state, cursor: action.cell };
    case "press":
      return press(state, action.cell);
    case "choose": {
      const ship = missingShips(state).find((item) => item.key === action.key);
      return ship && ship.key !== state.held?.ship.key ? holdNext({ ...putBack(state), cursor: null }, ship) : state;
    }
    case "rotate":
      return rotate(state);
    case "release":
      return state.held?.origin ? holdNext({ ...putBack(state), cursor: null }) : state;
    case "random":
      return { ...state, fleet: randomFleet(state.spec), held: null, cursor: null };
    case "clear":
      return holdNext({ ...state, fleet: [], held: null, cursor: null });
  }
}

function press(state: PlacementState, cell: string): PlacementState {
  // A touch on the preview confirms it where it is drawn. On a phone the finger
  // rarely lands on the same square twice.
  const drawn = placementPreview(state);
  if (drawn?.valid && drawn.cells.includes(cell)) return place(state, drawn.cells);

  const placed = shipAt(state, cell);
  if (placed) return lift(state, placed, cell);

  const aimed = { ...state, cursor: cell };
  const preview = placementPreview(aimed);
  if (!preview) return state;
  return preview.valid ? place(aimed, preview.cells) : aimed;
}

function place(state: PlacementState, cells: string[]): PlacementState {
  const { ship, orientation } = state.held!;
  const fleet = [...state.fleet, { ...ship, orientation, cells }];
  const next = { ...state, fleet, held: null, cursor: null };
  return holdNext(next, missingShips(next).find((item) => item.size === ship.size));
}

function lift(state: PlacementState, placed: ShipPlacement, cell: string): PlacementState {
  const { key, name, size, orientation } = placed;
  const { fleet } = putBack(state);
  return {
    ...state,
    fleet: fleet.filter((ship) => ship.key !== key),
    held: { ship: { key, name, size }, orientation, grab: placed.cells.indexOf(cell), origin: placed },
    cursor: cell,
  };
}

function rotate(state: PlacementState): PlacementState {
  const under = state.held ? null : shipAt(state, state.cursor);
  const from = under ? lift(state, under, state.cursor!) : state;
  if (!from.held) return state;
  const orientation: Orientation = from.held.orientation === "H" ? "V" : "H";
  return {
    ...from,
    held: { ...from.held, orientation },
    orientation: from.held.origin ? from.orientation : orientation,
  };
}

/** A ship that was lifted and not placed again goes back to where it was. */
function putBack(state: PlacementState): PlacementState {
  const origin = state.held?.origin;
  return { ...state, fleet: origin ? [...state.fleet, origin] : state.fleet, held: null };
}

function holdNext(state: PlacementState, ship = missingShips(state)[0]): PlacementState {
  return { ...state, held: ship ? { ship, orientation: state.orientation, grab: 0, origin: null } : null };
}
