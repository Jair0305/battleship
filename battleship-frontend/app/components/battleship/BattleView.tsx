"use client";

import type { ReactNode } from "react";
import type { BattleLine } from "../../lib/battle";
import type { FleetShip } from "../../lib/fleet";
import type { CellShot } from "../../lib/types";
import { GameButton, cn } from "../nightly/primitives";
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
 * A match on screen, against someone or against the computer. On a wide window:
 * the rival's sea, the clock and your fleet. On a phone: the marker, the rival's
 * sea across, and your fleet small beside the last move.
 */
export function BattleView({
  spec,
  rival,
  own,
  status,
  timed = true,
  stages,
  results,
  line,
  problem,
  tools,
  moves,
  chat,
  history,
  pending,
  watching = false,
  onShoot,
}: {
  spec: FleetShip[];
  rival: Sea;
  own: Sea;
  status: BattleStatus;
  /** Whether a clock runs above whose turn it is. Without one, the text is larger. */
  timed?: boolean;
  /** Every text the marker can show while playing and at the end. Their room is kept, so nothing moves. */
  stages: string[];
  results: string[];
  line: BattleLine;
  /** Why the last action failed. Takes the place of the line. */
  problem?: string | null;
  /** Buttons that open something. They keep their place from the start to the end of the match. */
  tools: ReactNode;
  /** Giving up or, once the match is over, what comes next. */
  moves: ReactNode;
  /** Below everything else: under the rival's sea and under your fleet. */
  chat?: ReactNode;
  history?: ReactNode;
  pending?: string | null;
  watching?: boolean;
  onShoot?: (cell: string) => void;
}) {
  const stageLook = cn("font-semibold", !timed && "text-lg leading-tight");
  return (
    <div className="battle" data-view={watching ? "watch" : "play"} data-turn={status.kind === "turn" && status.mine ? "mine" : undefined}>
      <div className="battle-head">
        <SeaName sea={rival} spec={spec} />
        <div className="battle-status">
          <Room top={timed ? "0:00" : null} texts={stages} look={stageLook} />
          <Room top="Perdiste" texts={status.kind === "result" ? [...results, status.detail] : results} look="font-semibold" />
          <div className="battle-face">
            {status.kind === "turn" && status.until !== null && (
              <Countdown until={status.until} className="battle-big" announce={status.mine} />
            )}
            <div className="battle-news" role="status">
              {status.kind === "result" ? (
                <>
                  <strong className="battle-big" data-outcome={status.outcome}>{status.title}</strong>
                  <span className="text-night-muted">{status.detail}</span>
                </>
              ) : (
                <span className={cn(stageLook, status.mine ? "text-night-accent" : "text-night-muted")}>{status.text}</span>
              )}
            </div>
          </div>
        </div>
        <SeaName sea={own} spec={spec} end />
      </div>
      <div className="battle-body">
        <div className="battle-rival">
          <SeaBoard first={!watching} label={rival.title} ships={rival.ships} shots={rival.shots} last={rival.last} pending={pending} onShoot={onShoot} />
        </div>
        <div className="battle-own">
          <SeaBoard label={own.title} ships={own.ships} shots={own.shots} last={own.last} />
        </div>
        <p className="battle-line" role="status">
          {problem ? <strong className="font-semibold text-[#ffb3b8]">{problem}</strong> : (
            <>
              <strong className="font-semibold text-night-text">{line.news}</strong>
              {line.next && <> <span className="text-night-muted">{line.next}</span></>}
            </>
          )}
        </p>
        <div className="battle-actions">
          <div className="battle-tools">{tools}</div>
          <div className="battle-moves">{moves}</div>
        </div>
      </div>
      <div className="battle-extra">
        <div className="min-w-0">{chat}</div>
        <div className="battle-history">{history}</div>
      </div>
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
    <GameButton
      variant="ghost"
      aria-expanded={open}
      aria-controls={panel}
      onClick={() => {
        onToggle();
        if (!open) requestAnimationFrame(() => document.getElementById(panel)?.scrollIntoView({ block: "nearest" }));
      }}
    >
      {children}
    </GameButton>
  );
}

function SeaName({ sea, spec, end = false }: { sea: Sea; spec: FleetShip[]; end?: boolean }) {
  return (
    <div className="battle-name" data-end={end || undefined}>
      <h2 className="font-semibold leading-tight text-night-text [overflow-wrap:anywhere]">
        <span className="battle-name-long">{sea.title}</span>
        <span className="battle-name-short">{sea.short}</span>
      </h2>
      <FleetBars spec={spec} shots={sea.shots} />
    </div>
  );
}

/** An invisible copy of what the marker may show, only to keep its size. */
function Room({ top, texts, look }: { top: string | null; texts: string[]; look: string }) {
  return (
    <div className="battle-face invisible" aria-hidden="true">
      {top && <strong className="battle-big">{top}</strong>}
      <span className="grid">
        {texts.map((text) => <span key={text} className={cn("col-start-1 row-start-1", look)}>{text}</span>)}
      </span>
    </div>
  );
}
