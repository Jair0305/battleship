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
  matchRoom,
  matchStage,
  rematchVotes,
  rivalSeat,
  type MatchSide,
  type TableMatch,
} from "../../lib/table";
import { GameButton } from "../nightly/primitives";
import { BattleTool, BattleView, type Sea } from "./BattleView";
import { ShotHistory } from "./ShotHistory";
import { TableChat } from "./TableChat";

/** A match at the table, from the last fleet being placed to the rematch. */
export function TableBattle({
  game,
  match,
  chat,
  hasAccount,
  rating,
  resigned,
  completed,
  onResign,
}: {
  game: TableGame;
  match: TableMatch;
  chat: TableChatState;
  hasAccount: boolean;
  rating: number | null;
  resigned: boolean;
  completed: boolean;
  onResign: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  // Beside the boards there is room for it. On a phone it goes below, for whoever asks.
  const [showChat, setShowChat] = useState(() => window.matchMedia("(min-width: 900px)").matches);
  const { table, busy, pending, offline } = game;
  const { watching, rival, own } = match;
  const over = isOver(table);
  const mine = isMyTurn(table);
  const { stages, results } = matchRoom(match, hasAccount);
  const seat = watching && over ? freeSeat(table) : null;

  return (
    <BattleView
      spec={table.fleetSpec}
      rival={sea(rival, `Mar de ${rival.name}`, rival.name)}
      own={watching ? sea(own, `Mar de ${own.name}`, own.name) : sea(own, "Tu flota", "Tu flota")}
      watching={watching}
      stages={stages}
      results={results}
      status={over
        ? { kind: "result", ...matchResult(table, match, rating) }
        : { kind: "turn", text: matchStage(table, match), mine, until: game.until }}
      line={matchLine(table, match, { resigned, completed })}
      problem={game.problem ?? (offline ? "Sin conexión. Reconectando." : null)}
      pending={pending}
      onShoot={mine ? game.shoot : undefined}
      chat={showChat && <div id="chat"><TableChat chat={chat} /></div>}
      history={showHistory && <div id="historial"><ShotHistory shots={match.shots} /></div>}
      tools={(
        <>
          <BattleTool panel="historial" open={showHistory} onToggle={() => setShowHistory(!showHistory)}>Historial</BattleTool>
          <BattleTool panel="chat" open={showChat} onToggle={() => setShowChat(!showChat)}>
            <span className="relative">
              Chat{" "}
              {/* Beside the label without taking room: a message must not move the buttons. */}
              {!showChat && chat.unread > 0 && (
                <span className="absolute left-full top-1/2 ml-1 -translate-y-1/2 rounded-night-sm bg-night-accent px-1.5 tracking-normal text-night-accent-ink">
                  {chat.unread}<span className="sr-only"> sin leer</span>
                </span>
              )}
            </span>
          </BattleTool>
        </>
      )}
      moves={(
        <>
          {!watching && !over ? <GameButton variant="danger" onClick={onResign}>Rendirse</GameButton> : (
            <GameButton variant="secondary" pending={busy === "leave"} onClick={game.leave}>Salir de la mesa</GameButton>
          )}
          {seat && (
            <GameButton pending={busy === "sit"} onClick={() => game.run("sit", () => api.sit(table.id, seat))}>Sentarse</GameButton>
          )}
          {over && !watching && (rivalSeat(table) ? (
            <GameButton
              pending={busy === "rematch" || rematchVotes(table).mine}
              onClick={() => game.run("rematch", () => api.rematch(table.id))}
            >
              Revancha
            </GameButton>
          ) : <GameButton pending={busy === "rival"} onClick={game.findRival}>Buscar rival</GameButton>)}
        </>
      )}
    />
  );
}

const sea = ({ ships, shots, last }: MatchSide, title: string, short: string): Sea => ({ title, short, ships, shots, last });
