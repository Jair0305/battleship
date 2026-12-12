import { BOARD_SIZE, FLEET, type ShipKey, type ShipPlacement } from "./types";

export type PlacementPreview = {
  cells: string[];
  valid: boolean;
  message: string | null;
};

export function fleetToCells(fleet: ShipPlacement[]) {
  const cells: Record<string, string> = {};
  for (const ship of fleet) {
    for (const cell of ship.cells) cells[cell] = ship.name;
  }
  return cells;
}

export function buildPlacementPreview(
  ship: { key: ShipKey; name: string; size: number },
  startCell: string,
  orientation: "H" | "V",
  fleet: ShipPlacement[],
): PlacementPreview {
  const start = parseCell(startCell);
  if (!start) return { cells: [], valid: false, message: "Celda invalida" };

  const cells = Array.from({ length: ship.size }, (_, index) => {
    const row = orientation === "V" ? start.row + index : start.row;
    const col = orientation === "H" ? start.col + index : start.col;
    return cellFrom(row, col);
  });

  if (cells.some((cell) => cell === null)) {
    return { cells: cells.filter(Boolean) as string[], valid: false, message: "Sale del tablero" };
  }

  const normalizedCells = cells as string[];
  const otherShips = fleet.filter((placed) => placed.key !== ship.key);
  const occupied = new Map<string, ShipKey>();
  for (const placed of otherShips) {
    for (const cell of placed.cells) occupied.set(cell, placed.key);
  }

  if (normalizedCells.some((cell) => occupied.has(cell))) {
    return { cells: normalizedCells, valid: false, message: "Se encima con otro barco" };
  }

  for (const cell of normalizedCells) {
    for (const occupiedCell of occupied.keys()) {
      if (touches(cell, occupiedCell)) {
        return { cells: normalizedCells, valid: false, message: "Los barcos no pueden tocarse" };
      }
    }
  }

  return { cells: normalizedCells, valid: true, message: null };
}

export function parseCell(cell: string) {
  const match = /^([A-J])(10|[1-9])$/.exec(cell);
  if (!match) return null;
  return {
    row: match[1].charCodeAt(0) - 65,
    col: Number(match[2]) - 1,
  };
}

export function cellFrom(row: number, col: number) {
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return null;
  return `${String.fromCharCode(65 + row)}${col + 1}`;
}

function touches(a: string, b: string) {
  const left = parseCell(a);
  const right = parseCell(b);
  if (!left || !right) return false;
  return Math.abs(left.row - right.row) <= 1 && Math.abs(left.col - right.col) <= 1;
}

export function randomFleet(spec = FLEET) {
  const occupied = new Set<string>();
  const ships: ShipPlacement[] = [];

  for (let restart = 0; restart < 200; restart += 1) {
    occupied.clear();
    ships.length = 0;
    let failed = false;
    for (const ship of spec) {
      let placed = false;
      for (let attempt = 0; attempt < 300 && !placed; attempt += 1) {
        const orientation = Math.random() > 0.5 ? "H" : "V";
        const maxRow = orientation === "V" ? BOARD_SIZE - ship.size : BOARD_SIZE - 1;
        const maxCol = orientation === "H" ? BOARD_SIZE - ship.size : BOARD_SIZE - 1;
        const row = Math.floor(Math.random() * (maxRow + 1));
        const col = Math.floor(Math.random() * (maxCol + 1));
        const cells = Array.from({ length: ship.size }, (_, index) => {
          const nextRow = orientation === "V" ? row + index : row;
          const nextCol = orientation === "H" ? col + index : col;
          return `${String.fromCharCode(65 + nextRow)}${nextCol + 1}`;
        });

        if (!canPlaceRandom(cells, occupied)) continue;
        cells.forEach((cell) => occupied.add(cell));
        ships.push({ ...ship, orientation, cells });
        placed = true;
      }
      if (!placed) {
        failed = true;
        break;
      }
    }
    if (!failed && ships.length === spec.length) return [...ships];
  }

  return fallbackFleet(spec);
}

function canPlaceRandom(cells: string[], occupied: Set<string>) {
  for (const cell of cells) {
    if (occupied.has(cell)) return false;
    for (const occupiedCell of occupied) {
      if (touches(cell, occupiedCell)) return false;
    }
  }
  return true;
}

function fallbackFleet(spec = FLEET) {
  const starts: Record<ShipKey, string[]> = {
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
  return spec.map((ship) => {
    const cells = starts[ship.key] ?? [];
    return { ...ship, orientation: "H" as const, cells };
  });
}
