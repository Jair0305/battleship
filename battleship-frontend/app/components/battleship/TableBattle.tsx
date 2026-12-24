"use client";

import { useState } from "react";
import type { TableGame } from "../../hooks/useTable";
import type { TableChatState } from "../../hooks/useTableChat";
import { api } from "../../lib/api";
import {
  freeSeat,
  isMyTurn,
  isOver,
  matchLine,
  matchResult,
  matchStage,
  rematchVotes,
  rivalSeat,
  type MatchSide,
  type TableMatch,
} from "../../lib/table";
import { Button } from "../ui";
import { BattlePanel, BattleTool, BattleView, type Sea } from "./BattleView";
import { ShotHistory } from "./ShotHistory";
import { TableChat } from "./TableChat";

/** A match at the table, from the last fleet being placed to the rematch. */
export function TableBattle({
  game,
  match,
  chat,
  rating,
  resigned,
  completed,
  onResign,
}: {
  game: TableGame;
  match: TableMatch;
  chat: TableChatState;
  rating: number | null;
  resigned: boolean;
  completed: boolean;
  onResign: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  // Beside the boards there is room for it. On a phone it goes below, for whoever asks.
  const [showChat, setShowChat] = useState(() => window.matchMedia("(min-width: 900px)").matches);
  const { table, pending, offline } = game;
  const { watching, rival, own } = match;
  const over = isOver(table);
  const mine = isMyTurn(table);

  return (
    <BattleView
      spec={table.fleetSpec}
      rival={sea(rival, `Mar de ${rival.name}`, rival.name)}
      own={watching ? sea(own, `Mar de ${own.name}`, own.name) : sea(own, "Tu flota", "Tu flota")}
      watching={watching}
      status={over
        ? { kind: "result", ...matchResult(table, match, rating) }
        : { kind: "turn", text: matchStage(table, match), mine, until: game.until }}
      line={matchLine(table, match, { resigned, completed })}
      problem={game.problem ?? (offline ? "Sin conexión. Reconectando." : null)}
      pending={pending}
      onShoot={mine ? game.shoot : undefined}
      chat={showChat && <BattlePanel id="chat" title="Chat"><TableChat chat={chat} /></BattlePanel>}
      history={showHistory && <BattlePanel id="historial" title="Historial"><ShotHistory shots={match.shots} /></BattlePanel>}
      tools={(
        <>
          <BattleTool panel="historial" open={showHistory} onToggle={() => setShowHistory(!showHistory)}>Historial</BattleTool>
          <BattleTool panel="chat" open={showChat} onToggle={() => setShowChat(!showChat)}>
            <span className="relative">
              Chat{" "}
              {/* Beside the label without taking room: a message must not move the buttons. */}
              {!showChat && chat.unread > 0 && (
                <span className="absolute left-full top-0 pl-1 tabular-nums">
                  <span aria-hidden="true">({chat.unread})</span>
                  <span className="sr-only">{chat.unread} sin leer</span>
                </span>
              )}
            </span>
          </BattleTool>
        </>
      )}
      leave={(over || watching) && (
        <Button variant="ghost" size="sm" pending={game.busy.includes("leave")} onClick={game.leave}>Salir de la mesa</Button>
      )}
      move={over ? <Next game={game} watching={watching} /> : !watching && (
        <Button variant="danger" size="sm" pending={game.busy.includes("resign")} onClick={onResign}>Rendirse</Button>
      )}
    />
  );
}

/** What comes after a match: the same rival, another one or, for whoever watched, the seat that is left. */
function Next({ game, watching }: { game: TableGame; watching: boolean }) {
  const { table, busy, run } = game;
  const seat = watching ? freeSeat(table) : null;
  if (seat) {
    return <Button variant="primary" size="sm" pending={busy.includes("sit")} onClick={() => run("sit", () => api.sit(table.id, seat))}>Sentarse</Button>;
  }
  if (watching) return null;
  if (!rivalSeat(table)) return <Button variant="primary" size="sm" pending={busy.includes("rival")} onClick={game.findRival}>Buscar rival</Button>;
  return (
    <Button
      variant="primary"
      size="sm"
      pending={busy.includes("rematch") || rematchVotes(table).mine}
      onClick={() => run("rematch", () => api.rematch(table.id))}
    >
      Revancha
    </Button>
  );
}

const sea = ({ ships, shots, last }: MatchSide, title: string, short: string): Sea => ({ title, short, ships, shots, last });
