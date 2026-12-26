"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { useGameMusic, useProblemSound } from "../../sound/hooks";
import { tableScene } from "../../sound/scenes";
import { EntryScreen } from "../EntryScreen";
import { MessagePage } from "../MessagePage";
import { Page } from "../Page";
import { Button, ButtonLink, Loading, Section } from "../ui";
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
    <MessagePage title="Esta mesa ya no existe" text="Busca rival o crea otra desde el inicio.">
      <ButtonLink variant="primary" href="/">Ir al inicio</ButtonLink>
    </MessagePage>
  );
}

const RETRY_MS = 3_000;

/** Nobody answered: there is no connection, or the proxy has no server behind it because it is starting again. */
function isUnanswered(error: unknown) {
  return error instanceof ApiError && (error.status === 0 || error.status > 500);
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

  // Their match may be running, so nobody has to ask for the table. Each failed attempt brings its own error.
  useEffect(() => {
    if (!isUnanswered(failure)) return;
    const timer = setTimeout(() => setAttempt((last) => last + 1), RETRY_MS);
    return () => clearTimeout(timer);
  }, [failure]);

  if (arrival) return <TableRoom arrival={arrival} session={session} />;
  if (!failure) return <Page><Loading label="Entrando a la mesa" /></Page>;
  if (failure instanceof ApiError && failure.status === 404) return <NoTable />;
  if (isUnanswered(failure)) {
    return (
      <MessagePage title="Sin conexión con el servidor" text="En cuanto responda, la mesa vuelve sola.">
        <ButtonLink href="/">Ir al inicio</ButtonLink>
      </MessagePage>
    );
  }
  return (
    <MessagePage title="No pudiste entrar a la mesa" text={errorText(failure)}>
      <Button variant="primary" onClick={() => { setFailure(null); setAttempt(attempt + 1); }}>Intentar de nuevo</Button>
      <ButtonLink href="/">Ir al inicio</ButtonLink>
    </MessagePage>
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
  const chat = useTableChat(table.id, session.displayName);
  const rating = useRatingChange(table, !session.guest);
  /** The match this person is asked about giving up: the next one starts without the question. */
  const [asking, setAsking] = useState<number | null>(null);
  /** Matches where this person gave up, or ran out of time placing the fleet. */
  const [resigned, setResigned] = useState<number | null>(null);
  const [completed, setCompleted] = useState<number | null>(null);
  const match = useMemo(() => (table.privateView || table.spectatorView ? readMatch(table) : null), [table]);
  useDocumentTitle(tableTitle(table, match));
  useGameMusic(tableScene(table));
  useProblemSound(match && game.problem);

  const { partidaId, privateView } = table;
  const playing = isPlaying(table);
  const placing = playing && privateView !== null && !privateView.ownShipsPlaced;
  const rival = match?.rival.name ?? "tu rival";
  const name = `${table.nombre}, ${table.salaNombre}`;
  const askToResign = () => setAsking(partidaId);

  if (!match) {
    return (
      <Page className="grid content-start gap-section lg:grid-cols-side">
        <div>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h1 className="min-w-0 text-control font-medium text-subtle wrap-anywhere">{name}</h1>
            <Button variant="ghost" size="sm" pending={game.busy.includes("leave")} onClick={game.leave} className="mr-hang">Salir de la mesa</Button>
          </div>
          <TableSeats game={game} />
        </div>
        <Section title="Chat"><TableChat chat={chat} /></Section>
      </Page>
    );
  }

  return (
    <Page match>
      <h1 className="sr-only">{name}</h1>

      {placing ? (
        <FleetPlacement
          key={partidaId}
          spec={table.fleetSpec}
          until={game.until}
          busy={game.busy.includes("ships")}
          problem={game.problem ?? (game.offline ? "Sin conexión. Reconectando." : null)}
          aside={(
            <>
              <p role="status" className="min-w-0 text-small text-subtle wrap-anywhere">
                {privateView.opponentShipsPlaced ? `${rival} ya colocó su flota.` : `${rival} coloca su flota.`}
              </p>
              <Button variant="danger" size="sm" pending={game.busy.includes("resign")} onClick={askToResign}>Rendirse</Button>
            </>
          )}
          chat={<Section title="Chat"><TableChat chat={chat} /></Section>}
          onConfirm={(fleet, byTime) => {
            if (byTime) setCompleted(partidaId);
            void game.run("ships", () => api.ships(table.id, fleet));
          }}
        />
      ) : (
        <TableBattle
          game={game}
          match={match}
          chat={chat}
          rating={rating}
          resigned={resigned === partidaId}
          completed={completed === partidaId}
          onResign={askToResign}
        />
      )}

      <ConfirmDialog
        open={asking === partidaId && playing && privateView !== null}
        title="Rendirse"
        onConfirm={async () => {
          if (await game.run("resign", () => api.resign(table.id))) setResigned(partidaId);
        }}
        onClose={() => setAsking(null)}
      >
        {rival} gana la partida{countsForRating(session, table) ? " y tu rating baja" : ""}.
      </ConfirmDialog>
    </Page>
  );
}

/** Only a match between two accounts does. */
function countsForRating(session: SessionUser, table: TableSnapshot) {
  return !session.guest && rivalSeat(table)?.guest === false;
}
