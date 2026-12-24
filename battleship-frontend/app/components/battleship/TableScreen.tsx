"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useSessionUser } from "../../hooks/useSessionUser";
import { useRatingChange, useTable } from "../../hooks/useTable";
import { useTableChat } from "../../hooks/useTableChat";
import { api, ApiError, createGuest, errorText } from "../../lib/api";
import {
  freeSeat,
  invitation,
  isPlaying,
  readMatch,
  rivalSeat,
  tableTitle,
  type Arrival,
} from "../../lib/table";
import type { SessionUser, TableSnapshot } from "../../lib/types";
import { EntryScreen } from "../EntryScreen";
import { GameButton, gameButtonClassName } from "../nightly/primitives";
import { ConfirmDialog } from "./ConfirmDialog";
import { FleetPlacement } from "./FleetPlacement";
import { TableBattle } from "./TableBattle";
import { TableChat } from "./TableChat";
import { TableSeats } from "./TableSeats";

export function TableScreen({ mesaId }: { mesaId: number }) {
  const session = useSessionUser();
  return session
    ? <TableArrival key={session.id} mesaId={mesaId} session={session} />
    : <TableInvitation mesaId={mesaId} />;
}

/** Somebody followed a link to the table: one button and they are at it. */
function TableInvitation({ mesaId }: { mesaId: number }) {
  const [about, setAbout] = useState("");
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    api.table(mesaId).then(
      (table) => setAbout(invitation(table)),
      (error) => setMissing(error instanceof ApiError && error.status === 404),
    );
  }, [mesaId]);
  if (missing) return <NoTable />;
  return <EntryScreen about={about} play="Entrar a la mesa" onPlay={createGuest} />;
}

function NoTable() {
  return (
    <div className="notice-page">
      <h1 className="font-display text-3xl leading-tight">Esta mesa ya no existe</h1>
      <p className="text-night-muted">Busca rival o crea otra desde el inicio.</p>
      <Link href="/" className={gameButtonClassName()}>Ir al inicio</Link>
    </div>
  );
}

function TableArrival({ mesaId, session }: { mesaId: number; session: SessionUser }) {
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(1);
  const tried = useRef(0);

  useEffect(() => {
    // Arriving takes a seat, so it happens once per attempt, also when React repeats the effect.
    if (tried.current === attempt) return;
    tried.current = attempt;
    arrive(mesaId).then(setArrival, setFailure);
  }, [mesaId, attempt]);

  if (arrival) return <TableRoom arrival={arrival} session={session} />;
  if (!failure) return <p role="status" className="notice-page text-night-muted">Entrando a la mesa.</p>;
  if (failure instanceof ApiError && failure.status === 404) return <NoTable />;
  return (
    <div className="notice-page" role="alert">
      <h1 className="font-display text-3xl leading-tight">No pudiste entrar a la mesa</h1>
      <p className="text-night-muted">{errorText(failure)}</p>
      <div className="flex flex-wrap gap-2">
        <GameButton onClick={() => { setFailure(null); setAttempt(attempt + 1); }}>Intentar de nuevo</GameButton>
        <Link href="/" className={gameButtonClassName("secondary")}>Ir al inicio</Link>
      </div>
    </div>
  );
}

/** Whoever arrives comes to play: if there is room, they sit down. */
async function arrive(mesaId: number): Promise<Arrival> {
  let table = await api.joinTable(mesaId);
  let problem: string | null = null;
  // Two people may want the same seat at once: the slower one still has the other.
  for (let tries = 0; tries < 2; tries += 1) {
    const seat = table.mySeat ? null : freeSeat(table);
    if (!seat) break;
    try {
      table = await api.sit(mesaId, seat);
      problem = null;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 409) throw error;
      problem = error.message;
      table = await api.table(mesaId);
      if (freeSeat(table) === seat) break;
    }
  }
  return { table, at: Date.now(), problem };
}

function TableRoom({ arrival, session }: { arrival: Arrival; session: SessionUser }) {
  const game = useTable(arrival);
  const { table } = game;
  const chat = useTableChat(table.id);
  const rating = useRatingChange(table, !session.guest);
  const [asking, setAsking] = useState(false);
  /** Matches where this person gave up, or ran out of time placing the fleet. */
  const [resigned, setResigned] = useState<number | null>(null);
  const [completed, setCompleted] = useState<number | null>(null);
  const match = useMemo(() => (table.privateView || table.spectatorView ? readMatch(table) : null), [table]);
  useDocumentTitle(tableTitle(table, match));

  const { partidaId, privateView } = table;
  const playing = isPlaying(table);
  const placing = playing && privateView !== null && !privateView.ownShipsPlaced;
  const rival = match?.rival.name ?? "tu rival";

  return (
    <div className="space-y-4">
      <h1 className="text-sm text-night-muted">{table.nombre}, {table.salaNombre}</h1>

      {placing ? (
        <FleetPlacement
          key={partidaId}
          spec={table.fleetSpec}
          until={game.until}
          busy={game.busy === "ships"}
          problem={game.problem ?? (game.offline ? "Sin conexión. Reconectando." : null)}
          aside={(
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="text-sm text-night-muted [overflow-wrap:anywhere]">
                {privateView.opponentShipsPlaced ? `${rival} ya colocó su flota.` : `${rival} coloca su flota.`}
              </p>
              <GameButton variant="danger" onClick={() => setAsking(true)}>Rendirse</GameButton>
            </div>
          )}
          onConfirm={(fleet, byTime) => {
            if (byTime) setCompleted(partidaId);
            void game.run("ships", () => api.ships(table.id, fleet));
          }}
        />
      ) : match ? (
        <TableBattle
          game={game}
          match={match}
          chat={chat}
          hasAccount={!session.guest}
          rating={rating}
          resigned={resigned === partidaId}
          completed={completed === partidaId}
          onResign={() => setAsking(true)}
        />
      ) : <TableSeats game={game} />}

      {(placing || !match) && <div className="table-chat-alone"><TableChat chat={chat} /></div>}

      {asking && playing && privateView && (
        <ConfirmDialog
          title="Rendirse"
          confirm="Rendirse"
          cancel="Seguir jugando"
          onConfirm={async () => {
            if (await game.run("resign", () => api.resign(table.id))) setResigned(partidaId);
          }}
          onClose={() => setAsking(false)}
        >
          {rival} gana la partida{countsForRating(session, table) ? " y tu rating baja" : ""}.
        </ConfirmDialog>
      )}
    </div>
  );
}

/** Only a match between two accounts does. */
function countsForRating(session: SessionUser, table: TableSnapshot) {
  return !session.guest && rivalSeat(table)?.guest === false;
}
