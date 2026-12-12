"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMountEffect } from "../hooks/useMountEffect";
import { useRouter } from "next/navigation";
import Leaderboard from "./Leaderboard";
import { api } from "../lib/api";
import type { LobbySnapshot, RoomSnapshot, TableSnapshot } from "../lib/types";
import { useRealtime } from "../hooks/useRealtime";
import {
  EmptyState,
  ErrorState,
  GameBadge,
  GameButton,
  GameCard,
  GamePanel,
  GameScore,
  GameSection,
  GameStatus,
  LoadingState,
} from "./nightly/primitives";

const stateLabel: Record<string, string> = {
  WAITING_FOR_PLAYERS: "Esperando",
  PLAYERS_SEATED: "Sentados",
  PLACING_SHIPS: "Colocando",
  READY_TO_START: "Listo",
  IN_PROGRESS: "Jugando",
  FINISHED: "Finalizada",
  ABANDONED: "Abandonada",
  CANCELLED: "Cancelada",
};

export default function Salas() {
  const router = useRouter();
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creatingSalaId, setCreatingSalaId] = useState<number | null>(null);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    try {
      setError(null);
      const snapshot = await api.lobby();
      if (requestId.current === id) setLobby(snapshot);
    } catch (err) {
      if (requestId.current === id) setError(err instanceof Error ? err.message : "No se pudo cargar el lobby");
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  useMountEffect(() => { void refresh(); });

  const connected = useRealtime([
    {
      topic: "/topic/lobby",
      onMessage: () => refresh(),
    },
  ], refresh);

  const rooms = useMemo(() => lobby?.salas ?? [], [lobby]);
  const onlineCount = lobby?.onlinePlayers.length ?? 0;
  const tableCount = rooms.reduce((count, room) => count + room.mesas.length, 0);

  const createTable = async (room: RoomSnapshot) => {
    if (!room.disponible || creatingSalaId !== null) return;
    setCreatingSalaId(room.id);
    try {
      const table = await api.createTable(room.id, `Mesa ${room.mesas.length + 1}`);
      router.push(`/juego/${table.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la mesa");
      setCreatingSalaId(null);
    }
  };

  // The destination joins once, including direct links and reloads.
  const joinTable = (table: TableSnapshot) => router.push(`/juego/${table.id}`);

  return (
    <>
    <section className="night-feature">
      <div className="night-scene" aria-hidden="true" />
      <div>
        <h1 className="font-display text-2xl uppercase sm:text-3xl">Duelo <span className="text-night-signal">contra CPU</span></h1>
        <p className="mt-1 text-sm text-night-muted">Practica tu puntería con dos niveles de dificultad. Sin rating.</p>
      </div>
      <Link href="/practica" className="night-feature-link">Jugar solo <span aria-hidden="true">→</span></Link>
    </section>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <GameSection
        eyebrow="Lobby público"
        title="Mesas activas"
        action={
          <div className="flex flex-wrap items-stretch gap-2">
            <GameStatus label="Conexión" value={connected ? "Tiempo real" : "Reconectando"} tone={connected ? "success" : "warning"} pulse={!connected} />
            <GameButton variant="secondary" onClick={refresh}>Refrescar</GameButton>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <GameScore label="En línea" value={lobby ? onlineCount : "—"} />
          <GameScore label="Mesas" value={lobby ? tableCount : "—"} tone="signal" />
        </div>

        {error && <ErrorState body={error} />}

        {loading ? (
          <LoadingState title="Cargando lobby" body="Buscando salas, mesas y jugadores online." />
        ) : rooms.length === 0 ? (
          <EmptyState title="Sin salas disponibles" body="Puedes practicar contra la computadora mientras se abre una sala." />
        ) : (
          <div className="space-y-5">
            {rooms.map((room) => (
              <RoomPanel
                key={room.id}
                room={room}
                creating={creatingSalaId === room.id}
                disabled={creatingSalaId !== null || !room.disponible}
                onCreate={() => createTable(room)}
                onJoin={joinTable}
              />
            ))}
          </div>
        )}
      </GameSection>

      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <GamePanel title="Usuarios online" eyebrow="Presencia" tone="success">
          {(lobby?.onlinePlayers ?? []).length === 0 ? (
            <EmptyState title="Lobby vacio" body="Cuando alguien entre, aparecera aqui." />
          ) : (
            <ul className="max-h-64 divide-y divide-white/[0.07] overflow-y-auto rounded-night-sm border border-white/[0.08] bg-[#0d0d0c]">
              {lobby!.onlinePlayers.map((player) => (
                <li key={player.id} className="nightly-row flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-white/[0.025]">
                  <span className="flex min-w-0 items-center gap-2 text-sm text-night-text">
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-night-success" />
                    <span className="truncate">{player.displayName}</span>
                  </span>
                  <GameBadge tone={player.guest ? "neutral" : "accent"}>{player.guest ? "Invitado" : player.rating}</GameBadge>
                </li>
              ))}
            </ul>
          )}
        </GamePanel>
        <Leaderboard />
      </aside>
    </div>
    </>
  );
}

function RoomPanel({
  room,
  creating,
  disabled,
  onCreate,
  onJoin,
}: {
  room: RoomSnapshot;
  creating: boolean;
  disabled: boolean;
  onCreate: () => void;
  onJoin: (table: TableSnapshot) => void;
}) {
  return (
    <GamePanel
      title={room.nombre}
      eyebrow="Sala"
      tone="signal"
      action={<GameButton onClick={onCreate} disabled={disabled}>{creating ? "Creando..." : "Crear mesa"}</GameButton>}
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <GameBadge tone="accent">{room.onlinePlayers} jugadores</GameBadge>
        <GameBadge>{room.spectators} espectadores</GameBadge>
        <GameBadge tone={room.disponible ? "success" : "warning"}>{room.disponible ? "Disponible" : "Cerrada"}</GameBadge>
      </div>

      {room.mesas.length === 0 ? (
        <EmptyState title="Sin mesas" body={room.disponible ? "Crea una mesa y elige un asiento para empezar." : "Esta sala está cerrada."} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3">
          {room.mesas.map((table, index) => (
            <TableCard key={table.id} table={table} index={index} onJoin={() => onJoin(table)} />
          ))}
        </div>
      )}
    </GamePanel>
  );
}

function TableCard({ table, index, onJoin }: { table: TableSnapshot; index: number; onJoin: () => void }) {
  const seats = [table.seatA, table.seatB];
  const isJoinable = table.estado !== "CANCELLED" && table.estado !== "CANCELADA";

  return (
    <GameCard interactive className="relative flex min-h-64 flex-col overflow-hidden" tone={table.estado === "IN_PROGRESS" ? "accent" : "neutral"}>
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-0.5 ${table.estado === "IN_PROGRESS" ? "bg-night-accent" : table.estado === "CANCELLED" || table.estado === "ABANDONED" ? "bg-white/10" : "bg-night-signal/60"}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-night-faint">Mesa {String(index + 1).padStart(2, "0")}</div>
          <h3 className="mt-1 truncate font-display text-2xl uppercase text-night-text">{table.nombre}</h3>
          <div className="mt-1 font-mono text-xs text-night-faint">#{table.id}</div>
        </div>
        <GameBadge tone={table.estado === "IN_PROGRESS" ? "accent" : table.estado === "FINISHED" ? "success" : "neutral"}>
          {stateLabel[table.estado] ?? table.estado}
        </GameBadge>
      </div>

      <div className="mt-5 flex-1 space-y-2">
        {seats.map((seat) => (
          <div key={seat.seat} className={`flex items-center justify-between gap-3 rounded-night-sm border px-3 py-2 text-sm ${seat.occupied ? seat.seat === "A" ? "border-night-info/20 bg-night-info/[0.04]" : "border-night-rival/20 bg-night-rival/[0.04]" : "border-dashed border-white/10 bg-[#090909]/60"}`}>
            <span className={`font-mono text-xs uppercase tracking-[0.16em] ${seat.seat === "A" ? "text-night-info" : "text-night-rival"}`}>Asiento {seat.seat}</span>
            <span className={seat.occupied ? "min-w-0 truncate text-night-text" : "text-night-faint"}>
              {seat.displayName || "Libre"}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-night-faint">
        <span className="font-mono">{table.spectators} espectadores</span>
        {table.privateView?.opponentShipsPlaced && <span className="text-night-accent">Rival listo</span>}
      </div>

      <GameButton onClick={onJoin} disabled={!isJoinable} variant={table.estado === "CANCELLED" ? "ghost" : "secondary"} className="mt-4 w-full">
        {!isJoinable ? "Cancelada" : table.mySeat ? "Volver a la mesa" : seats.every(seat => seat.occupied) ? "Ver mesa" : "Entrar"}
      </GameButton>
    </GameCard>
  );
}
