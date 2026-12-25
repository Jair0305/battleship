"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLiveData } from "../hooks/useRealtime";
import { api, ApiError, errorText } from "../lib/api";
import { lobbyRows } from "../lib/table";
import type { LobbySnapshot, SessionUser, TableSnapshot } from "../lib/types";
import { SeaCrop } from "./battleship/Board";
import { ShortRanking } from "./Ranking";
import { Button, ButtonLink, Card, Empty, List, ListRow, Loading, Notice, Section } from "./ui";

/** Nobody announces that somebody went quiet, so the list of who is online is read again now and then. */
const REREAD_MS = 60_000;

export function Lobby({ session, problem: before }: { session: SessionUser; problem: string | null }) {
  const router = useRouter();
  const { data: lobby, problem: unread, offline } = useLiveData("/topic/lobby", api.lobby, REREAD_MS);
  const [opening, setOpening] = useState<"rival" | "table" | null>(null);
  const [problem, setProblem] = useState(before);

  const open = async (what: "rival" | "table", ask: () => Promise<TableSnapshot>) => {
    if (opening) return;
    setOpening(what);
    setProblem(null);
    try {
      const table = await ask();
      router.push(`/juego/${table.id}`);
    } catch (error) {
      setProblem(errorText(error));
      setOpening(null);
    }
  };
  const findRival = () => open("rival", api.quickMatch);
  const createTable = () => open("table", async () => {
    const { salas } = lobby ?? await api.lobby();
    const room = salas.find((sala) => sala.disponible);
    if (!room) throw new ApiError("No hay lugar para otra mesa. Busca rival o entra a una de la lista.", 409);
    return api.createTable(room.id);
  });

  return (
    <>
      <h1 className="sr-only">Duelos</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <Mode
          title="Contra alguien"
          text="Hunde sus diez barcos antes de que hunda los tuyos."
          problem={problem}
          crop={["oooo", "xxxo", "oooo", "----"]}
        >
          <Button variant="primary" size="lg" pending={opening === "rival"} onClick={findRival}>Buscar rival</Button>
          <Button size="lg" pending={opening === "table"} onClick={createTable}>Crear mesa</Button>
        </Mode>
        <Mode title="Contra la CPU" text="Tres niveles. No cuenta para tu rating." crop={["#.#.", ".o#.", "#.#.", ".o.."]}>
          <ButtonLink variant="primary" size="lg" href="/practica">Practicar</ButtonLink>
        </Mode>
      </div>

      <div className="mt-12 grid gap-section lg:grid-cols-side">
        <Section title="Mesas" action={<Notice className="text-small text-subtle">{offline && lobby && "Sin conexión. Reconectando."}</Notice>}>
          {lobby ? <Tables lobby={lobby} />
            : unread ? <Notice tone="error">{unread}</Notice>
            : <Loading label="Buscando mesas" />}
        </Section>
        <div className="grid content-start gap-section">
          <ShortRanking me={session} />
          {lobby && <Online lobby={lobby} me={session.id} />}
        </div>
      </div>
    </>
  );
}

/** A way to play, with a corner of its board where there is room for it. */
function Mode({ title, text, problem, crop, children }: {
  title: string;
  text: string;
  /** Why its button did not work. */
  problem?: string | null;
  /** See `SeaCrop`. */
  crop: string[];
  children: ReactNode;
}) {
  return (
    <Card className="mode">
      <div className="mode-body">
        <h2 className="text-title">{title}</h2>
        {/* What went wrong takes the place of the text, so the button that did not work stays under the finger. */}
        <Notice tone="error" className="mt-2 max-w-xs">{problem}</Notice>
        {!problem && <p className="mt-2 max-w-xs text-balance text-subtle">{text}</p>}
        <div className="mt-auto flex flex-wrap gap-3 pt-6">{children}</div>
      </div>
      <SeaCrop rows={crop} />
    </Card>
  );
}

function Tables({ lobby }: { lobby: LobbySnapshot }) {
  const rows = lobbyRows(lobby);
  if (!rows.length) return <Empty>Nadie espera rival en este momento. Si buscas uno, quien llegue después juega contra ti.</Empty>;
  return (
    <List>
      {rows.map((row) => (
        <ListRow
          key={row.id}
          title={row.who}
          detail={row.where}
          action={(
            <ButtonLink size="sm" variant={row.action === "Volver" ? "primary" : "secondary"} href={`/juego/${row.id}`}>
              {row.action}<span className="sr-only">{row.about}</span>
            </ButtonLink>
          )}
        />
      ))}
    </List>
  );
}

const NAMES_SHOWN = 12;
const inWords = new Intl.ListFormat("es");

function Online({ lobby, me }: { lobby: LobbySnapshot; me: number }) {
  const names = lobby.onlinePlayers.filter((player) => player.id !== me).map((player) => player.displayName);
  const shown = names.slice(0, NAMES_SHOWN);
  if (names.length > NAMES_SHOWN) shown.push(`${names.length - NAMES_SHOWN} más`);
  return (
    <Section title="En línea">
      {names.length ? <p className="wrap-anywhere">{inWords.format(shown)}</p> : <Empty>Solo tú por ahora.</Empty>}
    </Section>
  );
}
