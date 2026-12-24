import { BOARD_SIZE, FLEET, type CellShot, type Orientation, type ShipKey, type ShipPlacement } from "./types";

export type FleetShip = { key: ShipKey; name: string; size: number };

export type PlacementPreview = {
  cells: string[];
  valid: boolean;
  message: string | null;
};

/** Every cell of the board, row by row: A1, A2, …, J10. */
export const CELLS: readonly string[] = Array.from({ length: BOARD_SIZE ** 2 }, (_, index) =>
  cellFrom(Math.floor(index / BOARD_SIZE), index % BOARD_SIZE)!);

const POSITIONS = new Map(CELLS.map((cell, index) =>
  [cell, { row: Math.floor(index / BOARD_SIZE), col: index % BOARD_SIZE }] as const));

const NEIGHBORS = new Map(CELLS.map((cell) => {
  const { row, col } = parseCell(cell)!;
  const around: string[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const next = dy || dx ? cellFrom(row + dy, col + dx) : null;
      if (next) around.push(next);
    }
  }
  return [cell, around] as const;
}));

/** The cells around one cell, diagonals included. */
export function neighbors(cell: string): readonly string[] {
  return NEIGHBORS.get(cell) ?? [];
}

export function parseCell(cell: string) {
  return POSITIONS.get(cell) ?? null;
}

export function cellFrom(row: number, col: number) {
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return null;
  return `${String.fromCharCode(65 + row)}${col + 1}`;
}

/** The part of a ship on one cell: the bow is its first square, at the left or at the top. */
export type HullSection = { axis: "h" | "v"; bow: boolean; stern: boolean };

/** Ships never touch, so a square beside this one that also has a ship is more of the same. */
export function hullSection(cell: string, hasShip: (cell: string) => boolean): HullSection {
  const { row, col } = parseCell(cell)!;
  const continues = (rows: number, cols: number) => {
    const next = cellFrom(row + rows, col + cols);
    return next !== null && hasShip(next);
  };
  return continues(-1, 0) || continues(1, 0)
    ? { axis: "v", bow: !continues(-1, 0), stern: !continues(1, 0) }
    : { axis: "h", bow: !continues(0, -1), stern: !continues(0, 1) };
}

/** Which ship is on each cell. Same shape as the server's `ownShips`. */
export function fleetToCells(fleet: ShipPlacement[]) {
  const cells: Record<string, ShipKey> = {};
  for (const ship of fleet) {
    for (const cell of ship.cells) cells[cell] = ship.key;
  }
  return cells;
}

/**
 * First cell of a ship held over `cell` by its square number `grab`. A ship that
 * would stick out is pulled back inside, so the edges are easy to reach.
 */
export function placementStart(size: number, cell: string, orientation: Orientation, grab = 0) {
  const at = parseCell(cell);
  if (!at) return null;
  const held = Math.min(grab, size - 1);
  const inside = (value: number) => Math.max(0, Math.min(value - held, BOARD_SIZE - size));
  return orientation === "H" ? cellFrom(at.row, inside(at.col)) : cellFrom(inside(at.row), at.col);
}

export function buildPlacementPreview(
  ship: FleetShip,
  startCell: string,
  orientation: Orientation,
  fleet: ShipPlacement[],
): PlacementPreview {
  const start = parseCell(startCell);
  if (!start) return { cells: [], valid: false, message: "Esa casilla no existe." };

  const cells: string[] = [];
  for (let index = 0; index < ship.size; index += 1) {
    const cell = orientation === "V" ? cellFrom(start.row + index, start.col) : cellFrom(start.row, start.col + index);
    if (cell) cells.push(cell);
  }
  if (cells.length < ship.size) return { cells, valid: false, message: "Se sale del tablero." };

  const occupied = new Set(fleet.filter((placed) => placed.key !== ship.key).flatMap((placed) => placed.cells));
  if (cells.some((cell) => occupied.has(cell))) {
    return { cells, valid: false, message: "Se encima con otro barco." };
  }
  if (cells.some((cell) => neighbors(cell).some((next) => occupied.has(next)))) {
    return { cells, valid: false, message: "Los barcos no pueden tocarse." };
  }
  return { cells, valid: true, message: null };
}

const SHIP_TYPES: Record<string, { one: string; many: string; article: string }> = {
  battleship: { one: "Acorazado", many: "Acorazados", article: "el" },
  cruiser: { one: "Crucero", many: "Cruceros", article: "el" },
  destroyer: { one: "Destructor", many: "Destructores", article: "el" },
  boat: { one: "Lancha", many: "Lanchas", article: "la" },
};

const shipType = (key: string) => SHIP_TYPES[key.replace(/_\d+$/, "")];

/** The server names ships by key ("cruiser_2"); people read "Crucero 2". */
export function shipName(key: string) {
  return FLEET.find((ship) => ship.key === key)?.name ?? shipType(key)?.one ?? "Barco";
}

export function shipWithArticle(key: string) {
  return `${shipType(key)?.article ?? "el"} ${shipName(key)}`;
}

/** The fleet grouped by kind of ship, longest first. */
export function fleetTypes(spec: FleetShip[] = FLEET) {
  const groups = new Map<number, FleetShip[]>();
  for (const ship of spec) groups.set(ship.size, [...(groups.get(ship.size) ?? []), ship]);
  return [...groups.entries()]
    .sort(([left], [right]) => right - left)
    .map(([size, ships]) => {
      const type = shipType(ships[0].key);
      return { size, ships, name: (ships.length > 1 ? type?.many : type?.one) ?? ships[0].name };
    });
}

/** Sizes of the ships already sunk. They never touch, so each group of sunk squares is one ship. */
export function sunkSizes(shots: Record<string, CellShot | undefined>) {
  const sizes: number[] = [];
  const seen = new Set<string>();
  for (const start of CELLS) {
    if (shots[start] !== "SUNK" || seen.has(start)) continue;
    const ship = [start];
    seen.add(start);
    for (const cell of ship) {
      for (const next of neighbors(cell)) {
        if (shots[next] !== "SUNK" || seen.has(next)) continue;
        seen.add(next);
        ship.push(next);
      }
    }
    sizes.push(ship.length);
  }
  return sizes;
}

/** A valid fleet at random. The ships in `placed` stay where they are. */
export function randomFleet(
  spec: FleetShip[] = FLEET,
  random: () => number = Math.random,
  placed: ShipPlacement[] = [],
): ShipPlacement[] {
  const missing = spec.filter((ship) => !placed.some((item) => item.key === ship.key));
  for (let restart = 0; restart < 200; restart += 1) {
    const fleet = [...placed];
    for (const ship of missing) {
      for (let attempt = 0; attempt < 300; attempt += 1) {
        const orientation: Orientation = random() < 0.5 ? "H" : "V";
        const along = Math.floor(random() * (BOARD_SIZE - ship.size + 1));
        const across = Math.floor(random() * BOARD_SIZE);
        const start = orientation === "H" ? cellFrom(across, along)! : cellFrom(along, across)!;
        const preview = buildPlacementPreview(ship, start, orientation, fleet);
        if (!preview.valid) continue;
        fleet.push({ ...ship, orientation, cells: preview.cells });
        break;
      }
    }
    if (fleet.length === spec.length) return fleet;
  }
  return fallbackFleet(spec);
}

function fallbackFleet(spec: FleetShip[]): ShipPlacement[] {
  const cells: Record<ShipKey, string[]> = {
    battleship_1: ["A1", "A2", "A3", "A4"],
    cruiser_1: ["C1", "C2", "C3"],
    cruiser_2: ["C6", "C7", "C8"],
    destroyer_1: ["E1", "E2"],
    destroyer_2: ["E5", "E6"],
    destroyer_3: ["E9", "E10"],
    boat_1: ["G1"],
    boat_2: ["G3"],
    boat_3: ["G5"],
    boat_4: ["G7"],
  };
  return spec.map((ship) => ({ ...ship, orientation: "H", cells: cells[ship.key] ?? [] }));
}
