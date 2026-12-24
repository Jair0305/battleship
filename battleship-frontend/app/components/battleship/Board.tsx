"use client";

import { memo, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";
import { BOARD_SIZE, type CellShot } from "../../lib/types";
import { CELLS, cellFrom, hullSection, neighbors, parseCell, shipName, type HullSection } from "../../lib/fleet";
import { placementPreview, shipAt, type PlacementState } from "../../lib/placement";
import { cx } from "../ui";

const ROWS = Array.from({ length: BOARD_SIZE }, (_, row) => CELLS.slice(row * BOARD_SIZE, (row + 1) * BOARD_SIZE));
const STEPS: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
const SHOT_NAME: Record<CellShot, string> = { MISS: "agua", HIT: "impacto", SUNK: "hundido" };

/** The rival's sea or your own fleet during a match. */
export const SeaBoard = memo(function SeaBoard({
  label,
  ships,
  shots,
  last,
  pending,
  waiting = false,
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
  /** The next shot is possible in a moment. The whole sea does not change its look for so little. */
  waiting?: boolean;
  /** Present only during your turn. Without it no cell looks like something to press. */
  onShoot?: (cell: string) => void;
  /** Ready for the keyboard as soon as it appears. */
  first?: boolean;
}) {
  const hasShip = (cell: string) => Boolean(ships[cell]) || shots[cell] === "HIT" || shots[cell] === "SUNK";
  return (
    <Grid
      label={label}
      first={first}
      onPress={onShoot && ((cell) => { if (!waiting && !shots[cell] && !pending) onShoot(cell); })}
      view={(cell) => {
        const shot = shots[cell];
        const ship = ships[cell];
        const known = [shot && SHOT_NAME[shot], ship && shipName(ship)].filter(Boolean).join(", ");
        const sent = pending === cell;
        return {
          open: !onShoot || Boolean(shot || ship),
          hull: hasShip(cell) ? hullSection(cell, hasShip) : undefined,
          // Until it sinks, nobody knows where a ship of the rival begins and ends.
          partial: shot === "HIT" && !ship,
          color: shot && shot !== "MISS" ? "text-danger" : ship ? "text-hull" : undefined,
          mark: sent ? "sent" : shot === "MISS" ? "water" : shot && "hit",
          state: sent ? "tiro en camino" : known || "sin tiro",
          possible: Boolean(onShoot && !waiting && !shot && !pending),
          last: last === cell,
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
        const draft = preview?.cells.includes(cell) ? preview : null;
        const cells = draft?.cells ?? ship?.cells;
        return {
          // No ship fits beside another one: there it is not a cell to press but plain floor.
          open: Boolean(ship) || near.has(cell),
          hull: cells && hullSection(cell, (other) => cells.includes(other)),
          draft: draft ? (draft.valid ? "fits" : "clash") : undefined,
          color: draft?.valid === false ? "text-danger" : ship && ship === over ? "text-action-pressed" : "text-text",
          state: ship ? ship.name : near.has(cell) ? "junto a un barco" : "libre",
          possible: Boolean(state.held || ship),
          grab: Boolean(ship && !draft),
        };
      }}
    />
  );
}

/**
 * A corner of a board, only to be looked at. One letter per cell: `-` closed, `.` open, `o` a shot that found water,
 * `x` one that found a ship and `#` a ship of yours.
 */
export function SeaCrop({ rows }: { rows: string[] }) {
  const at = (cell: string) => {
    const { row, col } = parseCell(cell)!;
    return rows[row]?.[col];
  };
  return (
    <span aria-hidden="true" className="ui-board sea-crop">
      {rows.map((row, y) => (
        <span key={y} className="flex">
          {[...row].map((kind, x) => {
            const cell = cellFrom(y, x)!;
            const hull = kind === "x" || kind === "#" ? hullSection(cell, (other) => at(other) === kind) : null;
            return (
              <span
                key={x}
                data-open={kind !== "-" || undefined}
                data-hull={hull?.axis}
                data-bow={hull?.bow || undefined}
                data-stern={hull?.stern || undefined}
                className={cx("ui-cell sea-cell", kind === "x" ? "text-danger" : "text-text")}
              >
                {kind === "x" ? MARKS.hit : kind === "o" && MARKS.water}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

type CellView = {
  /** Flat floor. The cells that look like the brand's tile are the ones worth pressing. */
  open: boolean;
  /** The section of a ship on this cell, in `color`. */
  hull?: HullSection;
  color?: string;
  partial?: boolean;
  /** Where the ship in hand would go. */
  draft?: "fits" | "clash";
  mark?: keyof typeof MARKS;
  /** What is read after the coordinate. */
  state: string;
  /** Whether pressing it does something. */
  possible: boolean;
  last?: boolean;
  /** Pressing it lifts a ship. */
  grab?: boolean;
};

const mark = (color: string, drawing: ReactNode) => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className={cx("pointer-events-none h-full w-full", color)}>{drawing}</svg>
);
const MARKS = {
  water: mark("text-water", <circle cx="10" cy="10" r="1.7" fill="currentColor" />),
  hit: mark("text-on-danger", <path d="M6.3 6.3l7.4 7.4m0-7.4l-7.4 7.4" fill="none" stroke="currentColor" strokeWidth="2.3" />),
  sent: mark("text-text", <circle cx="10" cy="10" r="3" fill="none" stroke="currentColor" strokeWidth="1.2" />),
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

  // The button that led here is gone. The keyboard continues on the board, unless the person is somewhere else, like
  // the chat. After a reload there was no button, and the ring on A1 would look like a mark of the match.
  useEffect(() => {
    const cameFromHere = navigator.userActivation?.hasBeenActive ?? true;
    if (first && cameFromHere && document.activeElement === document.body) {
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
    <div className="sea text-axis text-coordinate">
      <div aria-hidden="true" className="sea-columns">{ROWS[0].map((cell) => <span key={cell}>{cell.slice(1)}</span>)}</div>
      <div aria-hidden="true" className="sea-rows">{ROWS.map(([cell]) => <span key={cell}>{cell[0]}</span>)}</div>
      <div
        ref={grid}
        role="grid"
        aria-label={label}
        aria-readonly={onPress ? undefined : true}
        className="ui-board"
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
        {ROWS.map((cells) => (
          <div key={cells[0]} role="row" className="flex">
            {cells.map((cell) => {
              const { hull, ...look } = view(cell);
              return (
                <Cell key={cell} cell={cell} tabbable={cell === active} playable={Boolean(onPress)} {...look} axis={hull?.axis} bow={hull?.bow} stern={hull?.stern} />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const Cell = memo(function Cell({
  cell,
  open,
  color,
  axis,
  bow,
  stern,
  partial,
  draft,
  mark,
  state,
  possible,
  last,
  grab,
  tabbable,
  playable,
}: Omit<CellView, "hull"> & Partial<HullSection> & { cell: string; tabbable: boolean; playable: boolean }) {
  return (
    <button
      type="button"
      role="gridcell"
      data-cell={cell}
      data-interactive={possible || undefined}
      data-open={open || undefined}
      data-hull={axis}
      data-bow={bow || undefined}
      data-stern={stern || undefined}
      data-partial={partial || undefined}
      data-draft={draft}
      data-last={last || undefined}
      data-pending={mark === "sent" || undefined}
      aria-label={`${cell}, ${state}${last ? ", último tiro" : ""}`}
      aria-disabled={(playable && !possible) || undefined}
      tabIndex={tabbable ? 0 : -1}
      className={cx("ui-cell sea-cell", color, grab ? "cursor-grab" : !possible && "cursor-default")}
    >
      {mark && MARKS[mark]}
    </button>
  );
});
