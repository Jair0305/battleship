"use client";

import Link from "next/link";
import { useState } from "react";
import { BoardGrid } from "../components/battleship/BattleshipBoard";
import { GameBadge, GameButton, GamePanel } from "../components/nightly/primitives";
import { fleetToCells, randomFleet } from "../lib/fleet";
import { playTurn, startPractice, sunkCount, type PracticeMatch } from "../lib/practice";

export default function PracticePage() {
  const [match, setMatch] = useState<PracticeMatch | null>(null);
  const won = match?.winner === "player";
  return <div className="mx-auto max-w-[1100px] space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
      <div>
        <Link href="/" className="font-mono text-xs uppercase text-night-accent hover:underline">← Volver al inicio</Link>
        <h1 className="mt-2 font-display text-3xl uppercase">Práctica contra CPU</h1>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <GameBadge tone="info">Local · Sin rating</GameBadge>
        {match && <GameButton variant="ghost" onClick={() => setMatch(null)}>Cambiar nivel</GameButton>}
      </div>
    </div>

    {!match ? <section className="mx-auto max-w-2xl space-y-5 py-4">
      <div className="night-scene" aria-hidden="true" />
      <h2 className="font-display text-2xl uppercase">Elige a tu rival</h2>
      <p className="leading-6 text-night-muted">Las dos flotas se colocan al azar. Empiezas tú. Cada acierto te da otro disparo. Hunde los diez barcos antes que la computadora.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <button type="button" className="practice-choice" onClick={() => setMatch(startPractice("random"))}>
          <strong>Cadete</strong>Dispara al azar sin repetir casillas.
        </button>
        <button type="button" className="practice-choice" onClick={() => setMatch(startPractice("search"))}>
          <strong>Capitán</strong>Busca alrededor de cada impacto hasta hundir el barco.
        </button>
      </div>
    </section> : <>
      <div className="grid min-h-12 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div aria-live="polite" aria-atomic="true">
          <p className="text-sm font-medium text-night-accent">
            {match.winner ? (won ? "Victoria" : "Derrota") : match.log.length ? "Tu turno" : "Elige una casilla rival para comenzar"}
          </p>
          <p className="mt-1 min-h-8 font-mono text-xs text-night-muted sm:min-h-4">
            {match.log.length ? match.log.slice(0, 2).reverse().join("   /   ") : "Puedes cambiar tu flota antes del primer disparo."}
          </p>
        </div>
        {!match.log.length
          ? <GameButton variant="secondary" onClick={() => setMatch({ ...match, own: randomFleet() })}>Mezclar mi flota</GameButton>
          : <div className="flex min-h-10 items-center justify-center gap-4 font-mono text-xs text-night-muted">
              <span>• Agua</span><span className="text-night-danger">× Impacto</span>
              <span className="text-night-text">! Hundido</span>
            </div>}
      </div>
      {match.winner && <section className="nightly-result flex flex-wrap items-center justify-between gap-4 rounded-night border border-white/10 p-4"
        data-outcome={won ? "win" : "loss"} role="status">
        <h2 className="nightly-result-title font-display text-2xl uppercase">{won ? "Hundiste toda la flota" : "Tu flota se hundió"}</h2>
        <GameButton onClick={() => setMatch(startPractice(match.level))}>Otra partida</GameButton>
      </section>}
      <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
        <GamePanel eyebrow={match.level === "search" ? "Capitán" : "Cadete"} title="Radar rival" tone="accent">
          <BoardGrid title={`${sunkCount(match.opponent, match.sent)} de ${match.opponent.length} hundidos`}
            ships={match.winner ? fleetToCells(match.opponent) : {}} shots={match.sent}
            canShoot={!match.winner} onCellClick={cell => setMatch(playTurn(match, cell))} />
        </GamePanel>
        <GamePanel eyebrow="Defensa" title="Tu flota" tone="signal">
          <BoardGrid title={`${match.own.length - sunkCount(match.own, match.received)} barcos a flote`}
            ships={fleetToCells(match.own)} shots={match.received} />
        </GamePanel>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs text-night-muted">
        <span>{Object.keys(match.sent).length} disparos tuyos</span>
        <span>{Object.keys(match.received).length} disparos de la CPU</span>
      </div>
      {match.log.length > 0 && <details className="border-t border-white/10 py-3">
        <summary className="cursor-pointer text-sm text-night-muted">Últimos disparos</summary>
        <ol className="mt-2 space-y-1 font-mono text-xs">{match.log.map(line => <li key={line}>{line}</li>)}</ol>
      </details>}
    </>}
  </div>;
}
