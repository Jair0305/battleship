import { BOARD_SIZE, FLEET, type CellShot, type ShipKey, type ShipPlacement } from "./types";
import { CELLS, cellFrom, neighbors, parseCell, randomFleet, sunkSizes } from "./fleet";

export type Shots = Record<string, CellShot>;
export type PracticeLevel = "cadete" | "capitan" | "almirante";
export type PracticeSide = "player" | "cpu";
export type PracticeShot = { by: PracticeSide; cell: string; result: CellShot; ship: ShipKey | null };
export type PracticeMatch = {
  level: PracticeLevel;
  own: ShipPlacement[];
  opponent: ShipPlacement[];
  /** Shots at the computer's fleet. */
  sent: Shots;
  /** Shots at the player's fleet. */
  received: Shots;
  turn: PracticeSide;
  winner: PracticeSide | null;
  resigned: boolean;
  /** Real shots only, oldest first. Water marked around a sunk ship is not a shot. */
  history: PracticeShot[];
};

export function startPractice(level: PracticeLevel, own = randomFleet(), opponent = randomFleet()): PracticeMatch {
  return { level, own, opponent, sent: {}, received: {}, turn: "player", winner: null, resigned: false, history: [] };
}

export function sunkCount(fleet: ShipPlacement[], shots: Shots) {
  return fleet.filter((ship) => ship.cells.every((cell) => shots[cell] === "SUNK")).length;
}

/**
 * One shot against a fleet. Sinking a ship marks water around it exactly as the
 * server does (MultiplayerService.discardSunkShipPerimeter): every neighbour
 * inside the board that holds no ship and had not been shot.
 */
export function resolveShot(fleet: ShipPlacement[], shots: Shots, cell: string) {
  const ship = fleet.find((item) => item.cells.includes(cell));
  if (!ship) return { shots: { ...shots, [cell]: "MISS" } as Shots, result: "MISS" as CellShot, ship: null };

  const next: Shots = { ...shots, [cell]: "HIT" };
  if (!ship.cells.every((position) => next[position])) return { shots: next, result: "HIT" as CellShot, ship: null };

  const occupied = new Set(fleet.flatMap((item) => item.cells));
  for (const position of ship.cells) {
    next[position] = "SUNK";
    for (const around of neighbors(position)) {
      if (!occupied.has(around)) next[around] ??= "MISS";
    }
  }
  return { shots: next, result: "SUNK" as CellShot, ship: ship.key };
}

/** The player's shot. Returns the same match when that shot is not possible. */
export function playerShot(match: PracticeMatch, cell: string): PracticeMatch {
  if (match.winner || match.turn !== "player" || !parseCell(cell) || match.sent[cell]) return match;
  const shot = resolveShot(match.opponent, match.sent, cell);
  return {
    ...match,
    sent: shot.shots,
    // As at a table, a hit keeps the turn.
    turn: shot.result === "MISS" ? "cpu" : "player",
    winner: sunkCount(match.opponent, shot.shots) === match.opponent.length ? "player" : null,
    history: [...match.history, { by: "player", cell, result: shot.result, ship: shot.ship }],
  };
}

/** One shot of the computer, so the page can show them one by one. */
export function cpuShot(match: PracticeMatch, random: () => number = Math.random): PracticeMatch {
  if (match.winner || match.turn !== "cpu") return match;
  const cell = chooseTarget(match.received, match.level, random);
  if (!cell) return match;
  const shot = resolveShot(match.own, match.received, cell);
  return {
    ...match,
    received: shot.shots,
    turn: shot.result === "MISS" ? "player" : "cpu",
    winner: sunkCount(match.own, shot.shots) === match.own.length ? "cpu" : null,
    history: [...match.history, { by: "cpu", cell, result: shot.result, ship: shot.ship }],
  };
}

export function resignPractice(match: PracticeMatch): PracticeMatch {
  return match.winner ? match : { ...match, winner: "cpu", resigned: true };
}

/**
 * Where the computer shoots. It only sees the shots already made, never the
 * player's fleet.
 */
export function chooseTarget(shots: Shots, level: PracticeLevel, random: () => number = Math.random): string | null {
  const unknown = CELLS.filter((cell) => !shots[cell]);
  if (level === "cadete") return pick(unknown, random);

  const possible = unknown.filter((cell) => canHoldShip(cell, shots));
  const best = level === "almirante" ? likeliest(shots) : aroundHit(shots, new Set(possible));
  return pick(best.length ? best : possible.length ? possible : unknown, random);
}

function pick(cells: readonly string[], random: () => number) {
  return cells.length ? cells[Math.floor(random() * cells.length)] : null;
}

/** Ships never touch, so nothing fits beside a sunk ship or diagonal to a hit. */
function canHoldShip(cell: string, shots: Shots) {
  const { row, col } = parseCell(cell)!;
  return neighbors(cell).every((next) => {
    if (shots[next] === "SUNK") return false;
    if (shots[next] !== "HIT") return true;
    const other = parseCell(next)!;
    return other.row === row || other.col === col;
  });
}

/** Capitán: the four sides of a hit, or the two ends once there is a line. */
function aroundHit(shots: Shots, possible: Set<string>) {
  const hit = CELLS.find((cell) => shots[cell] === "HIT");
  if (!hit) return [];
  const { row, col } = parseCell(hit)!;
  // Reading order finds the first square of the ship: it grows right or down.
  const reach = (dy: number, dx: number) => {
    let steps = 1;
    while (shots[cellFrom(row + dy * steps, col + dx * steps) ?? ""] === "HIT") steps += 1;
    return steps;
  };
  const right = reach(0, 1);
  const down = reach(1, 0);
  const sides = [
    down === 1 && [row, col - 1],
    down === 1 && [row, col + right],
    right === 1 && [row - 1, col],
    right === 1 && [row + down, col],
  ];
  return sides.flatMap((side) => {
    const cell = side ? cellFrom(side[0], side[1]) : null;
    return cell && possible.has(cell) ? [cell] : [];
  });
}

/** Every way to place a ship of each size, as cell numbers, with the ring around it. */
const PLACEMENTS = new Map([...new Set(FLEET.map((ship) => ship.size))].map((size) => {
  const placements: Array<{ cells: number[]; ring: number[] }> = [];
  for (const [dy, dx] of size === 1 ? [[0, 1]] : [[0, 1], [1, 0]]) {
    for (let row = 0; row + dy * (size - 1) < BOARD_SIZE; row += 1) {
      for (let col = 0; col + dx * (size - 1) < BOARD_SIZE; col += 1) {
        const cells = Array.from({ length: size }, (_, index) => cellFrom(row + dy * index, col + dx * index)!);
        const ring = new Set(cells.flatMap((cell) => [...neighbors(cell)]).filter((cell) => !cells.includes(cell)));
        placements.push({
          cells: cells.map((cell) => CELLS.indexOf(cell)),
          ring: [...ring].map((cell) => CELLS.indexOf(cell)),
        });
      }
    }
  }
  return [size, placements] as const;
}));

/** How many ships of each size are still afloat, read from the sunk squares. */
function shipsLeft(shots: Shots) {
  const left = new Map<number, number>();
  for (const ship of FLEET) left.set(ship.size, (left.get(ship.size) ?? 0) + 1);
  for (const size of sunkSizes(shots)) left.set(size, Math.max(0, (left.get(size) ?? 0) - 1));
  return left;
}

/**
 * Almirante: the cell covered by most placements of the ships still afloat.
 * With an open hit, only placements that go through it count.
 */
function likeliest(shots: Shots) {
  const known = CELLS.map((cell) => shots[cell]);
  const chasing = known.includes("HIT");
  const weight = CELLS.map(() => 0);
  for (const [size, count] of shipsLeft(shots)) {
    if (!count) continue;
    for (const { cells, ring } of PLACEMENTS.get(size) ?? []) {
      if (cells.some((cell) => known[cell] === "MISS" || known[cell] === "SUNK")) continue;
      if (chasing && !cells.some((cell) => known[cell] === "HIT")) continue;
      if (ring.some((cell) => known[cell] === "HIT" || known[cell] === "SUNK")) continue;
      for (const cell of cells) {
        if (!known[cell]) weight[cell] += count;
      }
    }
  }
  const most = Math.max(...weight);
  return most ? CELLS.filter((_, cell) => weight[cell] === most) : [];
}