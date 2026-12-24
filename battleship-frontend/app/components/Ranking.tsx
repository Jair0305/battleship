"use client";

import { useLiveData } from "../hooks/useRealtime";
import { api } from "../lib/api";
import { isReader, leaders, outsideNote } from "../lib/ranking";
import type { RankingEntry, SessionUser } from "../lib/types";
import { Button, Empty, List, ListRow, Loading, Notice, Section, Table, TextLink, type TableColumn } from "./ui";

const SHORT = 5;

const COLUMNS: TableColumn<RankingEntry>[] = [
  { label: "Lugar", kind: "place", value: (entry) => entry.rank },
  { label: "Nombre", kind: "name", value: (entry) => entry.nombre },
  { label: "Rating", strong: true, value: (entry) => entry.puntos },
  { label: "Ganadas", value: (entry) => entry.wins },
  { label: "Perdidas", wideOnly: true, value: (entry) => entry.losses },
];

type Props = { me: SessionUser | null };

/** Every account by rating. */
export function FullRanking({ me }: Props) {
  const ranking = useRanking();
  const note = ranking.data && outsideNote(ranking.data, me);
  return (
    <section aria-labelledby="ranking-title" className="max-w-3xl">
      <h1 id="ranking-title" className="mb-6 text-title-lg">Clasificación</h1>
      {instead(ranking) ?? <Table aria-labelledby="ranking-title" columns={COLUMNS} rows={ranking.data!} rowKey={(entry) => entry.jugadorId} isOwn={isReader(me)} />}
      {note && <p className="mt-4 text-small text-subtle">{note}</p>}
      {ranking.problem && !ranking.data && <Button variant="primary" className="mt-6" onClick={ranking.retry}>Intentar de nuevo</Button>}
    </section>
  );
}

/** The first ones and, when it comes later, the place of whoever is looking. Beside something else. */
export function ShortRanking({ me }: Props) {
  const ranking = useRanking();
  const { data } = ranking;
  return (
    <Section title="Clasificación" action={data && data.length > SHORT ? <TextLink href="/clasificacion">Ver completa</TextLink> : undefined}>
      {instead(ranking) ?? (
        <List ordered>
          {leaders(data!, me, SHORT).map((entry) => (
            <ListRow
              key={entry.jugadorId}
              lead={entry.rank}
              title={entry.nombre}
              action={<span className="font-semibold tabular-nums">{entry.puntos}</span>}
              own={isReader(me)(entry)}
            />
          ))}
        </List>
      )}
    </Section>
  );
}

const useRanking = () => useLiveData("/topic/ranking/historico", api.ranking);

/** What is shown while there are no accounts to show. */
function instead({ data, problem }: ReturnType<typeof useRanking>) {
  if (data?.length) return null;
  if (data) return <Empty>Todavía no hay partidas entre dos cuentas.</Empty>;
  return problem ? <Notice tone="error">{problem}</Notice> : <Loading label="Cargando la clasificación" />;
}
