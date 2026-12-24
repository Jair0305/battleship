"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveData } from "../hooks/useRealtime";
import { api, ApiError, errorText } from "../lib/api";
import { lobbyRows } from "../lib/table";
import type { LobbySnapshot, SessionUser, TableSnapshot } from "../lib/types";
import { Ranking } from "./Ranking";
import { GameButton, cn, gameButtonClassName } from "./nightly/primitives";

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
    if (!room) throw new ApiError("No hay salas disponibles.", 409);
    return api.createTable(room.id);
  });

  return (
    <div className="lobby">
      <h1 className="sr-only">Duelos</h1>
      <div className="lobby-modes">
        <section className="nightly-frame lobby-mode">
          <h2 className="font-display text-2xl leading-none">Contra alguien</h2>
          <p>Hunde sus diez barcos antes de que hunda los tuyos.</p>
          <div className="lobby-mode-actions">
            <GameButton size="lg" pending={opening === "rival"} onClick={findRival}>Buscar rival</GameButton>
            <GameButton size="lg" variant="secondary" pending={opening === "table"} onClick={createTable}>Crear mesa</GameButton>
          </div>
        </section>
        <section className="nightly-frame lobby-mode">
          <h2 className="font-display text-2xl leading-none">Contra la CPU</h2>
          <p>Tres niveles. No cuenta para tu rating.</p>
          <div className="lobby-mode-actions">
            <Link href="/practica" className={gameButtonClassName("primary", "lg")}>Practicar</Link>
          </div>
        </section>
      </div>

      {problem && <p role="alert" className="text-[#ffb3b8]">{problem}</p>}

      <div className="lobby-lists">
        <section aria-labelledby="lobby-tables">
          <div className="lobby-title">
            <h2 id="lobby-tables" className="font-display text-xl leading-none">Mesas</h2>
            {offline && lobby && <p role="status" className="text-sm text-night-warning">Sin conexión. Reconectando.</p>}
          </div>
          {lobby
            ? <Tables lobby={lobby} searching={opening === "rival"} onSearch={findRival} />
            : <p role="status" className="text-night-muted">{unread ?? "Buscando mesas."}</p>}
        </section>
        <aside className="grid content-start gap-8">
          <Ranking short me={session} />
          {lobby && <Online lobby={lobby} me={session.id} />}
        </aside>
      </div>
    </div>
  );
}

function Tables({ lobby, searching, onSearch }: { lobby: LobbySnapshot; searching: boolean; onSearch: () => void }) {
  const rows = lobbyRows(lobby);
  if (!rows.length) {
    return (
      <div className="grid justify-items-start gap-4">
        <p className="text-night-muted">Nadie espera rival en este momento. Si buscas uno, quien llegue después juega contra ti.</p>
        <GameButton variant="secondary" pending={searching} onClick={onSearch}>Buscar rival</GameButton>
      </div>
    );
  }
  return (
    <ul className="lobby-rows">
      {rows.map((row) => (
        <li key={row.id}>
          <div className="min-w-0">
            <p className="font-medium [overflow-wrap:anywhere]">{row.who}</p>
            <p className="text-sm text-night-muted">{row.where}</p>
          </div>
          <Link href={`/juego/${row.id}`} className={cn(gameButtonClassName(row.action === "Volver" ? "primary" : "secondary"), "shrink-0")}>
            {row.action}<span className="sr-only"> {row.about}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const NAMES_SHOWN = 12;

function Online({ lobby, me }: { lobby: LobbySnapshot; me: number }) {
  const others = lobby.onlinePlayers.filter((player) => player.id !== me);
  const hidden = others.length - NAMES_SHOWN;
  return (
    <section aria-labelledby="lobby-online">
      <div className="lobby-title"><h2 id="lobby-online" className="font-display text-xl leading-none">En línea</h2></div>
      {others.length ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {others.slice(0, NAMES_SHOWN).map((player) => <li key={player.id} className="[overflow-wrap:anywhere]">{player.displayName}</li>)}
          {hidden > 0 && <li className="text-night-muted">y {hidden} más</li>}
        </ul>
      ) : <p className="text-night-muted">Solo tú por ahora.</p>}
    </section>
  );
}
