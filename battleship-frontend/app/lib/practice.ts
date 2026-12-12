import { BOARD_SIZE, type CellShot, type ShipPlacement } from "./types";
import { cellFrom, parseCell, randomFleet } from "./fleet";

type Shots = Record<string, CellShot>;
export type PracticeLevel = "random" | "search";
export type PracticeMatch = {
  level: PracticeLevel;
  own: ShipPlacement[];
  opponent: ShipPlacement[];
  sent: Shots;
  received: Shots;
  winner: "player" | "cpu" | null;
  log: string[];
};

const coordinates = Array.from({ length: BOARD_SIZE ** 2 }, (_, index) =>
  cellFrom(Math.floor(index / BOARD_SIZE), index % BOARD_SIZE)!);

export function startPractice(level: PracticeLevel): PracticeMatch {
  return { level, own: randomFleet(), opponent: randomFleet(), sent: {}, received: {}, winner: null, log: [] };
}

export function sunkCount(fleet: ShipPlacement[], shots: Shots) {
  return fleet.filter(ship => ship.cells.every(cell => shots[cell] === "SUNK")).length;
}

// Only past shots are available to the computer, never the player's fleet.
export function chooseTarget(shots: Shots, level: PracticeLevel) {
  const candidates = new Set<string>();
  if (level === "search") {
    for (const [cell, result] of Object.entries(shots)) {
      if (result !== "HIT") continue;
      const { row, col } = parseCell(cell)!;
      for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = cellFrom(row + dy, col + dx);
        if (next && !shots[next]) candidates.add(next);
      }
    }
  }
  const choices = candidates.size ? [...candidates] : coordinates.filter(cell => !shots[cell]);
  return choices[Math.floor(Math.random() * choices.length)];
}

function resolveShot(fleet: ShipPlacement[], shots: Shots, cell: string) {
  const ship = fleet.find(item => item.cells.includes(cell));
  shots[cell] = ship ? "HIT" : "MISS";
  if (ship && ship.cells.every(position => shots[position])) {
    for (const position of ship.cells) shots[position] = "SUNK";
    return "Hundido · " + ship.name;
  }
  return ship ? "Impacto" : "Agua";
}

export function playTurn(current: PracticeMatch, cell: string): PracticeMatch {
  if (current.winner || !parseCell(cell) || current.sent[cell]) return current;
  const sent = { ...current.sent };
  const received = { ...current.received };
  const log = [`Tú · ${cell} · ${resolveShot(current.opponent, sent, cell)}`];
  // As at a public table, the same player continues after a hit.
  if (sent[cell] === "MISS") {
    while (sunkCount(current.own, received) < current.own.length) {
      const target = chooseTarget(received, current.level);
      if (!target) break;
      const outcome = resolveShot(current.own, received, target);
      log.push(`CPU · ${target} · ${outcome}`);
      if (received[target] === "MISS") break;
    }
  }
  const winner = sunkCount(current.opponent, sent) === current.opponent.length ? "player"
    : sunkCount(current.own, received) === current.own.length ? "cpu" : null;
  return { ...current, sent, received, winner, log: [...log.reverse(), ...current.log].slice(0, 12) };
}
