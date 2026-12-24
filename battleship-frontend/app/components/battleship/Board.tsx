"use client";

import { memo, useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { BOARD_SIZE, type CellShot } from "../../lib/types";
import { CELLS, cellFrom, neighbors, parseCell, shipName } from "../../lib/fleet";
import { placementPreview, shipAt, type PlacementState } from "../../lib/placement";
import { cn } from "../nightly/primitives";

const ROWS = Array.from({ length: BOARD_SIZE }, (_, row) => CELLS.slice(row * BOARD_SIZE, (row + 1) * BOARD_SIZE));
const COLUMNS = Array.from({ length: BOARD_SIZE }, (_, col) => col + 1);
const STEPS: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
const SHOT_LOOK: Record<CellShot, string> = {
  MISS: "nightly-cell-miss",
  HIT: "nightly-cell-hit",
  SUNK: "nightly-cell-sunk",
};
const SHOT_NAME: Record<CellShot, string> = { MISS: "agua", HIT: "impacto", SUNK: "hundido" };

/** The rival's sea or your own fleet during a match. */
export const SeaBoard = memo(function SeaBoard({
  label,
  ships,
  shots,
  last,
  pending,
  onShoot,
  first,
}: {
  label: string;
  /** Known ships: cell → ship key. */
  ships: Record<string, string>;
  shots: Record<string, CellShot | undefined>;
  last?: string | null;
  /** Shot sent and not answered yet. */
  pending?: string | null;
  /** Present only while a shot is possible. */
  onShoot?: (cell: string) => void;
  /** Ready for the keyboard as soon as it appears. */
  first?: boolean;
}) {
  return (
    <Grid
      label={label}
      first={first}
      onPress={onShoot && ((cell) => { if (!shots[cell] && !pending) onShoot(cell); })}
      view={(cell) => {
        const shot = shots[cell];
        const ship = ships[cell];
        const known = [shot && SHOT_NAME[shot], ship && shipName(ship)].filter(Boolean).join(", ");
        return {
          look: shot ? SHOT_LOOK[shot] : ship ? "nightly-cell-ship" : "",
          mark: shot && (shot === "MISS" ? "•" : "×"),
          state: pending === cell ? "tiro en camino" : known || "sin tiro",
          possible: Boolean(onShoot && !shot && !pending),
          last: last === cell,
          pending: pending === cell,
        };
      }}
    />
  );
});

/** Your board while placing the fleet. */
export function PlacementBoard({
  state,
  onPress,
  onPoint,
}: {
  state: PlacementState;
  onPress: (cell: string) => void;
  onPoint: (cell: string | null) => void;
}) {
  const preview = placementPreview(state);
  const over = shipAt(state, state.cursor);
  const near = new Set(state.fleet.flatMap((ship) => ship.cells.flatMap((cell) => [...neighbors(cell)])));

  return (
    <Grid
      label="Tu tablero"
      first
      onPress={onPress}
      onPoint={onPoint}
      view={(cell) => {
        const ship = shipAt(state, cell);
        const drawn = preview?.cells.includes(cell);
        return {
          look: cn(
            drawn ? (preview?.valid ? "nightly-cell-fits" : "nightly-cell-clash")
              : ship ? "nightly-cell-ship"
              : near.has(cell) && "nightly-cell-near",
            ship && ship === over && "nightly-cell-over",
          ),
          state: ship ? ship.name : near.has(cell) ? "junto a un barco" : "libre",
          possible: Boolean(state.held || ship),
        };
      }}
    />
  );
}

type CellView = {
  look: string;
  mark?: string;
  /** What is read after the coordinate. */
  state: string;
  /** Whether pressing it does something. */
  possible: boolean;
  last?: boolean;
  pending?: boolean;
};

const cellOf = (event: SyntheticEvent) =>
  (event.target as Element).closest<HTMLElement>("[data-cell]")?.dataset.cell ?? null;

/** One tab stop: the arrows, Home and End move the focus and Enter presses. */
function Grid({
  label,
  first = false,
  view,
  onPress,
  onPoint,
}: {
  label: string;
  first?: boolean;
  view: (cell: string) => CellView;
  onPress?: (cell: string) => void;
  onPoint?: (cell: string | null) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(CELLS[0]);

  // The button that led here is gone. The keyboard continues on the board,
  // unless the person is somewhere else, like the chat.
  useEffect(() => {
    if (first && document.activeElement === document.body) {
      grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
    }
  }, [first]);

  const moveFocus = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey) return;
    const { row, col } = parseCell(active)!;
    const step = STEPS[event.key];
    let next: string | null;
    if (step) next = cellFrom(row + step[0], col + step[1]);
    else if (event.key === "Home") next = event.ctrlKey ? CELLS[0] : cellFrom(row, 0);
    else if (event.key === "End") next = event.ctrlKey ? CELLS[CELLS.length - 1] : cellFrom(row, BOARD_SIZE - 1);
    else return;
    // The page stays still under the board, also when the focus is at its edge.
    event.preventDefault();
    if (next) grid.current?.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus();
  };

  return (
    <div
      ref={grid}
      role="grid"
      aria-label={label}
      aria-readonly={onPress ? undefined : true}
      className="nightly-board nightly-ticks rounded-night-sm"
      onKeyDown={moveFocus}
      onClick={(event) => {
        const cell = cellOf(event);
        if (cell) onPress?.(cell);
      }}
      onFocus={(event) => {
        const cell = cellOf(event);
        if (!cell) return;
        setActive(cell);
        // A finger also focuses the cell it touches, but it is not pointing: that touch is a press.
        if (event.target.matches(":focus-visible")) onPoint?.(cell);
      }}
      onPointerOver={(event) => {
        const cell = cellOf(event);
        if (cell && event.pointerType !== "touch") onPoint?.(cell);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") onPoint?.(null);
      }}
    >
      <div className="nightly-board-row" aria-hidden="true">
        <span />
        {COLUMNS.map((col) => <span key={col} className="nightly-board-axis">{col}</span>)}
      </div>
      {ROWS.map((cells) => (
        <div key={cells[0]} role="row" className="nightly-board-row">
          <span className="nightly-board-axis" aria-hidden="true">{cells[0][0]}</span>
          {cells.map((cell) => (
            <Cell key={cell} cell={cell} tabbable={cell === active} playable={Boolean(onPress)} {...view(cell)} />
          ))}
        </div>
      ))}
    </div>
  );
}

const Cell = memo(function Cell({
  cell,
  look,
  mark,
  state,
  possible,
  last,
  pending,
  tabbable,
  playable,
}: CellView & { cell: string; tabbable: boolean; playable: boolean }) {
  return (
    <button
      type="button"
      role="gridcell"
      data-cell={cell}
      data-interactive={possible || undefined}
      data-last={last || undefined}
      data-pending={pending || undefined}
      aria-label={`${cell}, ${state}${last ? ", último tiro" : ""}`}
      aria-disabled={(playable && !possible) || undefined}
      tabIndex={tabbable ? 0 : -1}
      className={cn("nightly-cell", look)}
    >
      {mark}
    </button>
  );
});
