"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { BattleLine } from "../../lib/battle";
import type { FleetShip } from "../../lib/fleet";
import type { CellShot } from "../../lib/types";
import { Button, Section, Tile, cx } from "../ui";
import { SeaBoard } from "./Board";
import { Countdown } from "./Countdown";
import { FleetBars } from "./FleetBars";

export type Sea = {
  /** "Mar de bruno" or "Tu flota". */
  title: string;
  /** What fits beside the clock on a phone: "bruno". */
  short: string;
  ships: Record<string, string>;
  shots: Record<string, CellShot | undefined>;
  /** Last shot it received. */
  last: string | null;
};

export type BattleStatus =
  | { kind: "turn"; text: string; mine: boolean; until: number | null }
  | { kind: "result"; title: string; detail: string; outcome: "win" | "loss" | "neutral" };

/**
 * A match on screen, against someone or against the computer. On a wide window: the rival's sea, the marker and your
 * fleet. On a phone: the marker, the rival's sea across, and your fleet small beside the last move. See game.css.
 */
export function BattleView({
  spec,
  rival,
  own,
  status,
  line,
  problem,
  tools,
  leave,
  move,
  chat,
  history,
  pending,
  waiting,
  watching = false,
  onShoot,
}: {
  spec: FleetShip[];
  rival: Sea;
  own: Sea;
  status: BattleStatus;
  line: BattleLine;
  /** Why the last action failed. Takes the place of the line. */
  problem?: string | null;
  /** Buttons that open something. They keep their place from the start to the end of the match. */
  tools: ReactNode;
  /** The way out, while there is no match to lose. */
  leave?: ReactNode;
  /** Giving up or, once the match is over, what comes next. */
  move?: ReactNode;
  /** Below everything else: under the rival's sea and under your fleet. */
  chat?: ReactNode;
  history?: ReactNode;
  pending?: string | null;
  waiting?: boolean;
  watching?: boolean;
  onShoot?: (cell: string) => void;
}) {
  return (
    <div className="battle" data-view={watching ? "watch" : "play"}>
      <div className="battle-head">
        <SeaName sea={rival} spec={spec} />
        <Marker status={status} />
        <SeaName sea={own} spec={spec} own />
      </div>
      <div className="battle-rival">
        <SeaBoard first={!watching} label={rival.title} ships={rival.ships} shots={rival.shots} last={rival.last} pending={pending} waiting={waiting} onShoot={onShoot} />
      </div>
      <div className="battle-own">
        <SeaBoard label={own.title} ships={own.ships} shots={own.shots} last={own.last} />
      </div>
      <p role="status" className="battle-line text-control leading-snug wrap-anywhere wide:content-center wide:text-body">
        {problem ? <strong className="font-semibold text-danger">{problem}</strong> : (
          <>
            <strong className="font-semibold">{line.news}</strong>
            {line.next && <> <span className="block text-subtle wide:inline">{line.next}</span></>}
          </>
        )}
      </p>
      <div className="battle-actions">
        <div className="battle-tools ml-hang flex">{tools}</div>
        {leave && <div className="battle-leave mr-hang wide:mr-0 wide:last:mr-hang">{leave}</div>}
        {move && <div className="battle-move">{move}</div>}
      </div>
      {chat && <div className="battle-chat">{chat}</div>}
      {history && <div className="battle-history">{history}</div>}
    </div>
  );
}

/** Opens or closes a panel below the boards. On a phone it opens out of sight, so the page goes to it. */
export function BattleTool({ panel, open, onToggle, children }: {
  /** Id of the panel. */
  panel: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-expanded={open}
      aria-controls={panel}
      onClick={() => {
        onToggle();
        if (!open) requestAnimationFrame(() => document.getElementById(panel)?.scrollIntoView({ block: "nearest" }));
      }}
    >
      {children}
    </Button>
  );
}

/** What a tool opens. */
export function BattlePanel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <Section id={id} title={title} className="scroll-mb-4">{children}</Section>;
}

function SeaName({ sea, spec, own = false }: { sea: Sea; spec: FleetShip[]; own?: boolean }) {
  return (
    <div className="battle-name" data-own={own || undefined}>
      <h2 className="line-clamp-2 text-control font-semibold leading-tight wrap-anywhere wide:text-title-sm">
        <span className="hidden wide:inline">{sea.title}</span>
        <span className="wide:hidden">{sea.short}</span>
      </h2>
      <FleetBars spec={spec} shots={sea.shots} />
    </div>
  );
}

/** Whose turn it is and how long it lasts. The result takes the same place, and nothing around it moves. */
function Marker({ status }: { status: BattleStatus }) {
  const over = status.kind === "result";
  const wasOver = useRef(over);
  const news = useRef<HTMLDivElement>(null);

  // The button that gave up is gone, and the focus with it. It goes on from the result, unless it was somewhere else.
  useEffect(() => {
    const focused = document.activeElement;
    // For a moment it stays in the dialog that has just closed.
    const lost = !focused || focused === document.body || !focused.getClientRects().length;
    if (over && !wasOver.current && lost) news.current?.focus({ preventScroll: true });
    wasOver.current = over;
  }, [over]);

  return (
    <div className="battle-status grid content-start justify-items-center gap-1 text-center">
      {status.kind === "turn" && status.until !== null && (
        <Countdown until={status.until} announce={status.mine} className="text-score wide:text-score-lg" />
      )}
      <div ref={news} role="status" tabIndex={-1} className="battle-news grid justify-items-center gap-1 text-balance wrap-anywhere focus-visible:outline-none wide:gap-2">
        {status.kind === "result" ? (
          <>
            <span className="flex items-center gap-2 wide:flex-col wide:gap-4">
              {status.outcome === "win" && (
                <>
                  <Tile size={32} className="wide:hidden" />
                  <Tile size={64} className="hidden wide:block" />
                </>
              )}
              <strong className="text-title wide:text-title-lg">{status.title}</strong>
            </span>
            <span className="line-clamp-2 text-small leading-tight text-subtle wide:line-clamp-none wide:text-control">{status.detail}</span>
          </>
        ) : (
          <span
            className={cx(
              "line-clamp-2 font-semibold leading-tight wide:line-clamp-3",
              status.until === null ? "text-body wide:text-title-sm" : "text-small wide:text-control",
              !status.mine && "text-subtle",
            )}
          >
            {status.text}
          </span>
        )}
      </div>
    </div>
  );
}
