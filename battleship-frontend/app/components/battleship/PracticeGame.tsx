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
import { playAll, sound } from "../../sound";
import { practiceCues } from "../../sound/cues";
import { useGameMusic } from "../../sound/hooks";
import { PLACING, practiceScene } from "../../sound/scenes";
import { Page } from "../Page";
import { Button } from "../ui";
import { BattlePanel, BattleTool, BattleView, type BattleStatus } from "./BattleView";
import { SeaCrop } from "./Board";
import { ConfirmDialog } from "./ConfirmDialog";
import { FleetPlacement } from "./FleetPlacement";
import { ShotHistory } from "./ShotHistory";

const CPU = "La CPU";

/** `crop` is a sea after some of its shots. See `SeaCrop`. */
const LEVELS: Array<{ key: PracticeLevel; name: string; about: string; crop: string[] }> = [
  {
    key: "cadete",
    name: "Cadete",
    about: "Tira al azar.",
    crop: ["-oo---", "----o-", "o-----", "---oo-"],
  },
  {
    key: "capitan",
    name: "Capitán",
    about: "Cuando acierta, busca alrededor hasta hundir el barco.",
    crop: ["--o---", "-oxx--", "--o---", "------"],
  },
  {
    key: "almirante",
    name: "Almirante",
    about: "Tira donde más caben los barcos que te quedan.",
    crop: ["o---o-", "-o---o", "--o---", "---o--"],
  },
];
const levelName = (level: PracticeLevel) => LEVELS.find((item) => item.key === level)!.name;
/** For whoever prefers no motion the computer answers at once. */
const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function PracticeGame() {
  const [level, setLevel] = useState<PracticeLevel | null>(null);
  const [match, setMatch] = useState<PracticeMatch | null>(null);
  const [fleet, setFleet] = useState<ShipPlacement[]>();
  useGameMusic(match ? practiceScene(match) : level && PLACING);

  if (match) {
    return <PracticeBattle match={match} onChange={setMatch} onAgain={() => setMatch(null)} onLevels={() => { setMatch(null); setLevel(null); }} />;
  }
  if (level) {
    return (
      <Page match>
        <h1 className="sr-only">Práctica contra la CPU, nivel {levelName(level)}</h1>
        <FleetPlacement
          spec={FLEET}
          initial={fleet}
          confirm="Empezar partida"
          aside={(
            <>
              <p className="text-small text-subtle">Nivel {levelName(level)}</p>
              <Button variant="ghost" size="sm" onClick={() => setLevel(null)} className="mr-hang">Cambiar nivel</Button>
            </>
          )}
          onConfirm={(own) => {
            sound.play("horn", { duck: 2 });
            setFleet(own);
            setMatch(startPractice(level, own));
          }}
        />
      </Page>
    );
  }
  return <PracticeLevels onChoose={setLevel} />;
}

function PracticeLevels({ onChoose }: { onChoose: (level: PracticeLevel) => void }) {
  const record = usePracticeRecord();
  return (
    <Page>
      <h1 className="text-title-lg">Práctica contra la CPU</h1>
      <p className="mt-3 max-w-xl text-pretty text-subtle">Elige cómo tira la CPU. No cuenta para tu rating.</p>
      <ul className="mt-8 grid max-w-3xl gap-3">
        {LEVELS.map(({ key, name, about, crop }) => {
          const { won, lost } = record[key];
          return (
            <li key={key} className="level">
              <button
                type="button"
                className="relative w-full overflow-hidden rounded-card border-control border-control-line bg-surface p-card text-left transition-colors duration-fast can-hover:bg-raised pressed:bg-line"
                onClick={() => onChoose(key)}
              >
                <span className="flex flex-wrap items-baseline gap-x-3">
                  <strong className="text-title-sm">{name}</strong>
                  {won + lost > 0 && <span className="text-small tabular-nums">Ganadas {won}, perdidas {lost}</span>}
                </span>
                <span className="mt-1 block max-w-md text-subtle">{about}</span>
                <SeaCrop rows={crop} />
              </button>
            </li>
          );
        })}
      </ul>
    </Page>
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
    playAll(practiceCues(match, next, isCalm()));
    onChange(next);
    if (next.winner) addPracticeResult(next.level, next.winner === "player");
  };

  // One shot at a time, so it is clear what the computer did.
  const answer = useEffectEvent(() => advance(cpuShot(match)));
  useEffect(() => {
    if (winner || turn !== "cpu") return;
    const timer = setTimeout(() => answer(), isCalm() ? 0 : 300 + Math.random() * 300);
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
    : { kind: "turn", text: mine ? "Tu turno" : "Turno de la CPU", mine, until: null };
  useDocumentTitle(status.kind === "result" ? status.title : status.text);

  return (
    <Page match>
      <h1 className="sr-only">Práctica contra la CPU, nivel {levelName(match.level)}</h1>
      <BattleView
        spec={FLEET}
        rival={{ title: "Mar de la CPU", short: "CPU", ships: rivalCells, shots: match.sent, last: lastOf("player") }}
        own={{ title: "Tu flota", short: "Tu flota", ships: ownCells, shots: match.received, last: lastOf("cpu") }}
        status={status}
        line={match.resigned ? { news: "Te rendiste." } : shots.length
          ? describeShot(shots[shots.length - 1])
          : { news: "Empiezas tú.", next: "Toca una casilla del mar de la CPU." }}
        // The computer answers in half a second.
        waiting={!mine}
        onShoot={winner ? undefined : (cell) => advance(playerShot(match, cell))}
        history={showHistory && <BattlePanel id="historial" title="Historial"><ShotHistory shots={shots} /></BattlePanel>}
        tools={<BattleTool panel="historial" open={showHistory} onToggle={() => setShowHistory(!showHistory)}>Historial</BattleTool>}
        leave={winner && <Button variant="ghost" size="sm" onClick={onLevels}>Cambiar nivel</Button>}
        // Two buttons and not one that changes, or giving up would leave the focus on the one that starts over.
        move={winner
          ? <Button key="again" variant="primary" size="sm" onClick={onAgain}>Otra partida</Button>
          : <Button key="resign" variant="danger" size="sm" onClick={() => setAsking(true)}>Rendirse</Button>}
      />

      <ConfirmDialog
        open={asking && !winner}
        title="Rendirse"
        onConfirm={() => advance(resignPractice(match))}
        onClose={() => setAsking(false)}
      >
        La partida termina y cuenta como perdida contra {levelName(match.level)}.
      </ConfirmDialog>
    </Page>
  );
}
