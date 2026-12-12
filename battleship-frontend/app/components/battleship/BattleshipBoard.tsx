"use client";

import { BOARD_SIZE, type CellShot } from "../../lib/types";
import { cn } from "../nightly/primitives";
import { parseCell, type PlacementPreview } from "../../lib/fleet";

const rows = Array.from({ length: BOARD_SIZE }, (_, index) => String.fromCharCode(65 + index));
const cols = Array.from({ length: BOARD_SIZE }, (_, index) => index + 1);

const shotLabels = { MISS: "Agua", HIT: "Impacto", SUNK: "Hundido" };

export function PlacementBoard({
  ships,
  preview,
  onCellClick,
  onCellEnter,
  onCellLeave,
}: {
  ships: Record<string, string>;
  preview: PlacementPreview | null;
  onCellClick: (cell: string) => void;
  onCellEnter: (cell: string) => void;
  onCellLeave: () => void;
}) {
  const previewCells = new Set(preview?.cells ?? []);
  const blockedCells = placementBlockedCells(ships);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="truncate font-display text-xl uppercase text-night-text">Tu flota</h3>
        <span className={preview?.valid === false ? "font-mono text-xs text-night-danger" : "font-mono text-xs text-night-faint"}>
          {preview?.message ?? "Elige una casilla"}
        </span>
      </div>
      <BoardFrame>
        <div />
        {cols.map((col) => (
          <AxisLabel key={col}>{col}</AxisLabel>
        ))}
        {rows.map((row) => (
          <div key={row} className="contents">
            <AxisLabel>{row}</AxisLabel>
            {cols.map((col) => {
              const cell = `${row}${col}`;
              const hasShip = Boolean(ships[cell]);
              const inPreview = previewCells.has(cell);
              const isBlocked = !hasShip && blockedCells.has(cell);
              return (
                <button
                  key={cell}
                  type="button"
                  onClick={() => onCellClick(cell)}
                  onMouseEnter={() => onCellEnter(cell)}
                  onMouseLeave={onCellLeave}
                  onFocus={() => onCellEnter(cell)}
                  onBlur={onCellLeave}
                  aria-label={isBlocked ? `${cell}, zona de separacion bloqueada` : `Colocar barco en ${cell}`}
                  className={placementCellClassName(hasShip, isBlocked, inPreview, preview?.valid ?? true)}
                  title={isBlocked ? `${cell} - zona de separacion` : cell}
                />
              );
            })}
          </div>
        ))}
      </BoardFrame>
    </div>
  );
}

export function BoardGrid({
  title,
  ships,
  shots,
  canShoot = false,
  disabledReason,
  onCellClick,
}: {
  title: string;
  ships: Record<string, string>;
  shots: Record<string, CellShot | undefined>;
  canShoot?: boolean;
  disabledReason?: string | null;
  onCellClick?: (cell: string) => void;
}) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="truncate font-display text-xl uppercase text-night-text">{title}</h3>
        {disabledReason && <span className="shrink-0 font-mono text-[0.65rem] uppercase tracking-[0.12em] text-night-faint">{disabledReason}</span>}
      </div>
      <BoardFrame>
        <div />
        {cols.map((col) => (
          <AxisLabel key={col}>{col}</AxisLabel>
        ))}
        {rows.map((row) => (
          <div key={row} className="contents">
            <AxisLabel>{row}</AxisLabel>
            {cols.map((col) => {
              const cell = `${row}${col}`;
              const shot = shots[cell];
              const hasShip = Boolean(ships[cell]);
              const interactive = Boolean(canShoot && onCellClick && !shot);
              return (
                <button
                  key={cell}
                  type="button"
                  onClick={() => interactive && onCellClick?.(cell)}
                  disabled={!interactive}
                  aria-label={`${interactive ? "Disparar a" : "Celda"} ${cell}${hasShip ? ` con ${ships[cell]}` : ""}${shot ? `, ${shotLabels[shot]}` : ""}`}
                  title={`${cell}${hasShip ? ` - ${ships[cell]}` : ""}${shot ? ` - ${shotLabels[shot]}` : ""}`}
                  data-interactive={interactive}
                  className={cellClassName(hasShip, shot)}
                >
                  {shot === "MISS" ? "•" : shot === "HIT" ? "×" : shot === "SUNK" ? "!" : ""}
                </button>
              );
            })}
          </div>
        ))}
      </BoardFrame>
    </div>
  );
}

function BoardFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-w-0 max-w-full overflow-x-auto pb-2">
      <div className="nightly-board nightly-ticks mx-auto grid w-full max-w-[484px] grid-cols-[18px_repeat(10,minmax(0,1fr))] gap-[2px] rounded-night-sm p-1 sm:gap-1 sm:p-2">
        {children}
      </div>
    </div>
  );
}

function AxisLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 items-center justify-center font-mono text-[0.65rem] text-night-signal/60">
      {children}
    </div>
  );
}

function cellClassName(hasShip: boolean, shot: CellShot | undefined) {
  return cn(
    "nightly-cell",
    shot === "MISS" && "nightly-cell-miss",
    shot === "HIT" && "nightly-cell-hit",
    shot === "SUNK" && "nightly-cell-sunk",
    !shot && hasShip && "nightly-cell-ship",
  );
}

function placementCellClassName(hasShip: boolean, isBlocked: boolean, inPreview: boolean, previewValid: boolean) {
  return cn(
    "nightly-cell cursor-crosshair",
    !inPreview && isBlocked && "nightly-cell-placement-blocked",
    inPreview && previewValid && "border-night-success/70 bg-night-success/25",
    inPreview && !previewValid && "border-night-danger/70 bg-night-danger/25",
    !inPreview && hasShip && "nightly-cell-ship",
  );
}

function placementBlockedCells(ships: Record<string, string>) {
  const occupied = new Set(Object.keys(ships));
  const blocked = new Set<string>();

  for (const cell of occupied) {
    const parsed = parseCell(cell);
    if (!parsed) continue;
    for (let row = parsed.row - 1; row <= parsed.row + 1; row += 1) {
      for (let col = parsed.col - 1; col <= parsed.col + 1; col += 1) {
        if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) continue;
        const neighbor = `${String.fromCharCode(65 + row)}${col + 1}`;
        if (!occupied.has(neighbor)) blocked.add(neighbor);
      }
    }
  }

  return blocked;
}
