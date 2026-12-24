"use client";

import Link from "next/link";
import { useLiveData } from "../hooks/useRealtime";
import { api } from "../lib/api";
import type { RankingEntry, SessionUser } from "../lib/types";
import { cn } from "./nightly/primitives";

const SHORT = 5;

/** Best accounts by rating. The short one goes beside something else and links to the whole list. */
export function Ranking({ short = false, me }: { short?: boolean; me: SessionUser | null }) {
  const { data, problem } = useLiveData("/topic/ranking/historico", api.ranking);
  const Title = short ? "h2" : "h1";
  return (
    <section aria-labelledby="ranking-title">
      <div className="lobby-title">
        <Title id="ranking-title" className={cn("font-display leading-none", short ? "text-xl" : "text-3xl sm:text-4xl")}>Clasificación</Title>
        {short && data && data.length > SHORT && <Link href="/clasificacion" className="nightly-link">Ver completa</Link>}
      </div>
      {!data ? <p role="status" className="text-night-muted">{problem ?? "Cargando la clasificación."}</p>
        : !data.length ? <p className="text-night-muted">Todavía no hay partidas entre dos cuentas.</p>
        : short ? <ShortRanking entries={data.slice(0, SHORT)} me={me} />
        : <FullRanking entries={data} me={me} />}
    </section>
  );
}

const isMe = (entry: RankingEntry, me: SessionUser | null) => me !== null && !me.guest && entry.jugadorId === me.usuarioId;

function ShortRanking({ entries, me }: { entries: RankingEntry[]; me: SessionUser | null }) {
  return (
    <ol className="ranking-short">
      {entries.map((entry) => (
        <li key={entry.jugadorId} aria-current={isMe(entry, me) || undefined}>
          <span className="text-night-muted">{entry.rank}</span>
          <span className="[overflow-wrap:anywhere]">{entry.nombre}</span>
          <strong>{entry.puntos}</strong>
        </li>
      ))}
    </ol>
  );
}

function FullRanking({ entries, me }: { entries: RankingEntry[]; me: SessionUser | null }) {
  return (
    <table className="ranking-full">
      <thead>
        <tr><th scope="col">Lugar</th><th scope="col">Nombre</th><th scope="col">Rating</th><th scope="col">Ganadas</th><th scope="col">Perdidas</th></tr>
      </thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.jugadorId} aria-current={isMe(entry, me) || undefined}>
            <td>{entry.rank}</td>
            <th scope="row">{entry.nombre}</th>
            <td><strong>{entry.puntos}</strong></td>
            <td>{entry.wins}</td>
            <td>{entry.losses}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
