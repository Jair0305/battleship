"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { countShots, describeShot, type SeenShot } from "../../lib/battle";
import { fleetToCells } from "../../lib/fleet";
import {
  cpuShot,
  playerShot,
  resignPractice,
  startPractice,
  type PracticeLevel,
  type PracticeMatch,
} from "../../lib/practice";
import { addPracticeResult, usePracticeRecord } from "../../lib/practiceRecord";
import { FLEET, type ShipPlacement } from "../../lib/types";
import { GameButton } from "../nightly/primitives";
import { BattleView, type BattleStatus } from "./BattleView";
import { ConfirmDialog } from "./ConfirmDialog";
import { FleetPlacement } from "./FleetPlacement";
import { ShotHistory } from "./ShotHistory";

const CPU = "La CPU";
const TURNS = ["Tu turno", "Turno de la CPU"];
const LEVELS: Array<{ key: PracticeLevel; name: string; about: string }> = [
  { key: "cadete", name: "Cadete", about: "Tira al azar." },
  { key: "capitan", name: "Capitán", about: "Cuando acierta, busca alrededor hasta hundir el barco." },
  { key: "almirante", name: "Almirante", about: "Tira donde más caben los barcos que te quedan." },
];
const levelName = (level: PracticeLevel) => LEVELS.find((item) => item.key === level)!.name;

export function PracticeGame() {
  const [level, setLevel] = useState<PracticeLevel | null>(null);
  const [match, setMatch] = useState<PracticeMatch | null>(null);
  const [fleet, setFleet] = useState<ShipPlacement[]>();

  if (match) {
    return <PracticeBattle match={match} onChange={setMatch} onAgain={() => setMatch(null)} onLevels={() => { setMatch(null); setLevel(null); }} />;
  }
  if (level) {
    return (
      <div className="space-y-4">
        <h1 className="text-sm text-night-muted">Práctica contra la CPU, nivel {levelName(level)}</h1>
        <FleetPlacement
          spec={FLEET}
          initial={fleet}
          confirm="Empezar partida"
          aside={<GameButton variant="ghost" onClick={() => setLevel(null)}>Cambiar nivel</GameButton>}
          onConfirm={(own) => {
            setFleet(own);
            setMatch(startPractice(level, own));
          }}
        />
      </div>
    );
  }
  return <PracticeLevels onChoose={setLevel} />;
}

function PracticeLevels({ onChoose }: { onChoose: (level: PracticeLevel) => void }) {
  const record = usePracticeRecord();
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl">Práctica contra la CPU</h1>
        <p className="mt-3 text-night-muted">Hunde sus diez barcos antes de que hunda los tuyos. No cuenta para tu rating.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {LEVELS.map(({ key, name, about }) => {
          const { won, lost } = record[key];
          return (
            <li key={key} className="grid">
              <button type="button" className="practice-choice" onClick={() => onChoose(key)}>
                <strong>{name}</strong>
                <span>{about}</span>
                <span className="mt-auto pt-2 text-night-text">
                  {won + lost ? `Ganadas ${won}, perdidas ${lost}` : "Sin partidas todavía"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PracticeBattle({
  match,
  onChange,
  onAgain,
  onLevels,
}: {
  match: PracticeMatch;
  onChange: (match: PracticeMatch) => void;
  onAgain: () => void;
  onLevels: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const { winner, turn } = match;

  const advance = (next: PracticeMatch) => {
    if (next === match) return;
    onChange(next);
    if (next.winner) addPracticeResult(next.level, next.winner === "player");
  };

  // One shot at a time, so it is clear what the computer did.
  const answer = useEffectEvent(() => advance(cpuShot(match)));
  useEffect(() => {
    if (winner || turn !== "cpu") return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => answer(), calm ? 0 : 300 + Math.random() * 300);
    return () => clearTimeout(timer);
  }, [winner, turn, match.history.length]);

  const shots = useMemo(() => match.history.map((shot, index): SeenShot => ({
    by: shot.by === "cpu" ? CPU : null,
    at: shot.by === "cpu" ? null : "la CPU",
    cell: shot.cell,
    result: shot.result,
    ship: shot.ship,
    final: Boolean(winner) && index === match.history.length - 1,
  })), [match.history, winner]);
  const lastOf = (side: "player" | "cpu") => match.history.findLast((shot) => shot.by === side)?.cell ?? null;
  const ownCells = useMemo(() => fleetToCells(match.own), [match.own]);
  const rivalCells = useMemo(() => (winner ? fleetToCells(match.opponent) : {}), [match.opponent, winner]);
  const mine = turn === "player";

  const status: BattleStatus = winner
    ? {
        kind: "result",
        title: winner === "player" ? "Ganaste" : "Perdiste",
        detail: countShots(shots.filter((shot) => !shot.by).length),
        outcome: winner === "player" ? "win" : "loss",
      }
    : { kind: "turn", text: TURNS[mine ? 0 : 1], mine, until: null };
  useDocumentTitle(status.kind === "result" ? status.title : status.text);

  return (
    <div className="space-y-4">
      <h1 className="text-sm text-night-muted">Práctica contra la CPU, nivel {levelName(match.level)}</h1>
      <BattleView
        spec={FLEET}
        rival={{ title: "Mar de la CPU", short: "CPU", ships: rivalCells, shots: match.sent, last: lastOf("player") }}
        own={{ title: "Tu flota", short: "Tu flota", ships: ownCells, shots: match.received, last: lastOf("cpu") }}
        status={status}
        turns={TURNS}
        line={match.resigned ? { news: "Te rendiste." } : shots.length
          ? describeShot(shots[shots.length - 1])
          : { news: "Empiezas tú.", next: "Toca una casilla del mar de la CPU." }}
        onShoot={mine && !winner ? (cell) => advance(playerShot(match, cell)) : undefined}
        history={<div id="historial" hidden={!showHistory}><ShotHistory shots={shots} /></div>}
        actions={(
          <>
            <GameButton variant="ghost" aria-expanded={showHistory} aria-controls="historial" onClick={() => setShowHistory(!showHistory)}>
              Historial
            </GameButton>
            {winner ? (
              <>
                <GameButton variant="secondary" onClick={onLevels}>Cambiar nivel</GameButton>
                <GameButton onClick={onAgain}>Otra partida</GameButton>
              </>
            ) : <GameButton variant="danger" onClick={() => setAsking(true)}>Rendirse</GameButton>}
          </>
        )}
      />

      {asking && !winner && (
        <ConfirmDialog
          title="Rendirse"
          confirm="Rendirse"
          cancel="Seguir jugando"
          onConfirm={() => advance(resignPractice(match))}
          onClose={() => setAsking(false)}
        >
          La partida termina y cuenta como perdida contra {levelName(match.level)}.
        </ConfirmDialog>
      )}
    </div>
  );
}
