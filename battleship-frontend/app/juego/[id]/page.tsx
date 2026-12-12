"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useParams, useRouter } from "next/navigation";
import EntryScreen from "../../components/EntryScreen";
import { api } from "../../lib/api";
import {
  FLEET,
  type ChatMessage,
  type ShipPlacement,
  type ShipKey,
  type TableSnapshot,
} from "../../lib/types";
import { useSessionUser } from "../../hooks/useSessionUser";
import { useRealtime } from "../../hooks/useRealtime";
import { buildPlacementPreview, randomFleet } from "../../lib/fleet";
import { TableSurface } from "../../components/battleship/TableSurface";
import type { Seat } from "../../components/battleship/TableWidgets";
import { GamePanel, LoadingState } from "../../components/nightly/primitives";

type ActionResult = TableSnapshot | void;

let clockSnapshot = Date.now();
let clockTimer: number | null = null;
const clockListeners = new Set<() => void>();

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (clockTimer === null) {
    clockSnapshot = Date.now();
    clockTimer = window.setInterval(() => {
      clockSnapshot = Date.now();
      clockListeners.forEach((current) => current());
    }, 1000);
  }

  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer !== null) {
      window.clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

function getClockSnapshot() {
  return clockSnapshot;
}

function getServerClockSnapshot() {
  return 0;
}

function isChatMessage(message: unknown): message is ChatMessage {
  if (!message || typeof message !== "object") return false;
  const item = message as Partial<ChatMessage>;
  return typeof item.sender === "string" && typeof item.content === "string"
    && typeof item.type === "string" && typeof item.receivedAt === "string";
}

function appendChatMessage(current: ChatMessage[], message: ChatMessage) {
  const alreadyShown = current.some(
    (item) =>
      item.sender === message.sender &&
      item.content === message.content &&
      item.type === message.type &&
      item.receivedAt === message.receivedAt,
  );
  if (alreadyShown) return current;
  return [...current, message]
    .sort((a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt))
    .slice(-50);
}

export default function TablePage() {
  const params = useParams<{ id: string }>();
  const mesaId = Number(params.id);

  if (!Number.isFinite(mesaId)) {
    return <ShellMessage title="Mesa invalida" body="Regresa al lobby y elige una mesa disponible." />;
  }

  return <TableExperience key={mesaId} mesaId={mesaId} />;
}

function TableExperience({ mesaId }: { mesaId: number }) {
  const session = useSessionUser();

  if (!session) {
    return <EntryScreen />;
  }

  return <AuthedTableExperience key={session.id} mesaId={mesaId} />;
}

function AuthedTableExperience({ mesaId }: { mesaId: number }) {
  const router = useRouter();
  const [table, setTable] = useState<TableSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fleet, setFleet] = useState<ShipPlacement[]>([]);
  const [selectedShipKey, setSelectedShipKey] = useState<ShipKey>(FLEET[0].key);
  const [orientation, setOrientation] = useState<"H" | "V">("H");
  const [hoverCell, setHoverCell] = useState<string | null>(null);
  const [shotMessage, setShotMessage] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const clientNow = useSyncExternalStore(subscribeClock, getClockSnapshot, getServerClockSnapshot);
  const [lastSnapshotAt, setLastSnapshotAt] = useState(() => Date.now());
  const lastPartidaIdRef = useRef<number | null>(null);
  const chatSendingRef = useRef(false);
  const [sendingChat, setSendingChat] = useState(false);
  const actionInFlight = useRef(false);
  const newestServerTime = useRef(-Infinity);
  const joined = useRef(false);
  const initialJoin = useRef<Promise<TableSnapshot> | null>(null);

  const applyTable = useCallback((snapshot: TableSnapshot) => {
    const timestamp = Date.parse(snapshot.serverNow);
    if (Number.isFinite(timestamp)) {
      if (timestamp < newestServerTime.current) return;
      newestServerTime.current = timestamp;
    }
    if (snapshot.partidaId !== lastPartidaIdRef.current) setShotMessage(null);
    const isNewPlacementRound =
      snapshot.partidaId !== null &&
      snapshot.partidaId !== lastPartidaIdRef.current &&
      Boolean(snapshot.privateView) &&
      !snapshot.privateView?.ownShipsPlaced &&
      (snapshot.estado === "PLACING_SHIPS" || snapshot.estado === "READY_TO_START");
    if (isNewPlacementRound) {
      const nextFleetSpec = snapshot.fleetSpec?.length ? snapshot.fleetSpec : FLEET;
      setFleet([]);
      setSelectedShipKey(nextFleetSpec[0]?.key ?? FLEET[0].key);
      setHoverCell(null);
    }
    lastPartidaIdRef.current = snapshot.partidaId;
    setTable(snapshot);
    setLastSnapshotAt(Date.now());
  }, []);

  const refreshTable = useCallback(async () => {
    if (!joined.current) return;
    try {
      const snapshot = await api.table(mesaId);
      if (joined.current) applyTable(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la mesa");
    }
  }, [applyTable, mesaId]);

  useEffect(() => {
    let alive = true;
    const boot = () => {
      setError(null);
      initialJoin.current ??= api.joinTable(mesaId);
      initialJoin.current
        .then((snapshot) => {
          if (!alive || !snapshot) return;
          joined.current = true;
          applyTable(snapshot);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (!alive) return;
          setError(err instanceof Error ? err.message : "No se pudo cargar la mesa");
          setLoading(false);
        });
    };
    boot();
    return () => {
      alive = false;
      joined.current = false;
    };
  }, [applyTable, mesaId]);

  const resync = async () => {
    // A seat can be taken over HTTP before the first STOMP subscription
    // finishes. Merge the gap with any messages already delivered live.
    try {
      await initialJoin.current;
      if (!joined.current) return;
      void refreshTable();
      const recent = await api.recentChat(mesaId);
      if (joined.current && Array.isArray(recent) && recent.length) {
        setChatMessages(current => recent.filter(isChatMessage).reduce(appendChatMessage, current));
      }
    } catch {
      // Join and table errors are reported by their own handlers. A failed
      // catch-up must not disconnect the live channel or erase the draft.
    }
  };

  const connected = useRealtime([
    {
      topic: `/topic/mesas/${mesaId}`,
      onMessage: refreshTable,
    },
    {
      topic: `/topic/mesas/${mesaId}/chat`,
      onMessage: (message) => {
        try {
          const next: unknown = JSON.parse(message.body);
          if (isChatMessage(next)) setChatMessages(current => appendChatMessage(current, next));
        } catch {
          // Ignore malformed notifications; the table snapshot remains authoritative.
        }
      },
    },
  ], resync);

  const mySeat = table?.mySeat ?? table?.privateView?.mySeat ?? null;
  const mySeatSnapshot = mySeat ? seatByCode(table, mySeat) : null;
  const opponentSeat = mySeat === "A" ? table?.seatB : mySeat === "B" ? table?.seatA : null;
  const bothSeatsOccupied = Boolean(table?.seatA.occupied && table.seatB.occupied);
  const isActiveRound = table?.estado === "PLACING_SHIPS" || table?.estado === "READY_TO_START" || table?.estado === "IN_PROGRESS";
  const canTakeSeat = Boolean(table && !mySeat && !isActiveRound);
  const isMyTurn = Boolean(table?.privateView && table.estado === "IN_PROGRESS" && table.turnoActualJugadorId === table.privateView.myJugadorId);
  const fleetSpec = table?.fleetSpec?.length ? table.fleetSpec : FLEET;
  const selectedShip = fleetSpec.find((ship) => ship.key === selectedShipKey) ?? fleetSpec[0];
  const placedKeys = new Set(fleet.map((ship) => ship.key));
  const unplacedCount = fleetSpec.length - placedKeys.size;
  const estimatedServerNow = table?.serverNow ? Date.parse(table.serverNow) + (clientNow - lastSnapshotAt) : clientNow;
  const readyRemaining = secondsRemaining(table?.readyDeadlineAt ?? null, estimatedServerNow);
  const placementRemaining = secondsRemaining(table?.placementDeadlineAt ?? null, estimatedServerNow);
  const turnRemaining = secondsRemaining(table?.turnDeadlineAt ?? null, estimatedServerNow);
  const placementPreview = selectedShip && hoverCell
    ? buildPlacementPreview(selectedShip, hoverCell, orientation, fleet)
    : null;
  const canPlaceShips = Boolean(
    table?.privateView &&
      (table.estado === "PLACING_SHIPS" || table.estado === "READY_TO_START") &&
      !table.privateView.ownShipsPlaced,
  );

  const runAction = useCallback(async (label: string, action: () => Promise<ActionResult>) => {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(label);
    setError(null);
    setShotMessage(null);
    try {
      const next = await action();
      if (next) applyTable(next);
      else if (label !== "leave") await refreshTable();
    } catch (err) {
      setError(err instanceof Error ? err.message : "La accion no se pudo completar");
    } finally {
      actionInFlight.current = false;
      setBusy(null);
    }
  }, [applyTable, refreshTable]);

  const handleSit = (seat: Seat) => runAction(`sit-${seat}`, () => api.sit(mesaId, seat));
  const handleStand = () => runAction("stand", () => api.stand(mesaId));
  const handleReady = () => runAction("ready", () => api.ready(mesaId));
  const handlePlaceFleet = () => {
    if (fleet.length !== fleetSpec.length) {
      setError(`Te faltan ${fleetSpec.length - fleet.length} barcos por colocar`);
      return;
    }
    runAction("ships", () => api.ships(mesaId, fleet));
  };
  const handleRandomFleet = () => {
    const nextFleet = randomFleet(fleetSpec);
    setFleet(nextFleet);
    const firstUnplaced = fleetSpec.find((ship) => !nextFleet.some((placed) => placed.key === ship.key));
    if (firstUnplaced) setSelectedShipKey(firstUnplaced.key);
    setHoverCell(null);
    setError(null);
  };
  const handleClearFleet = () => {
    setFleet([]);
    setSelectedShipKey(fleetSpec[0]?.key ?? FLEET[0].key);
    setHoverCell(null);
    setError(null);
  };
  const handlePlaceSelectedShip = (cell: string) => {
    if (!selectedShip || !canPlaceShips || actionInFlight.current) return;
    const preview = buildPlacementPreview(selectedShip, cell, orientation, fleet);
    if (!preview.valid) {
      setError(preview.message ?? "Posicion invalida");
      return;
    }
    const placement: ShipPlacement = {
      ...selectedShip,
      orientation,
      cells: preview.cells,
    };
    const nextFleet = [...fleet.filter((ship) => ship.key !== selectedShip.key), placement];
    setFleet(nextFleet);
    const nextShip = fleetSpec.find((ship) => !nextFleet.some((placed) => placed.key === ship.key));
    if (nextShip) setSelectedShipKey(nextShip.key);
    setHoverCell(null);
    setError(null);
  };
  const handleRemoveShip = (shipKey: ShipKey) => {
    setFleet((current) => current.filter((ship) => ship.key !== shipKey));
    setSelectedShipKey(shipKey);
    setError(null);
  };
  const handleResign = () => runAction("resign", () => api.resign(mesaId));
  const handleRematch = () => runAction("rematch", () => api.rematch(mesaId));
  const handleShot = useCallback((cell: string) =>
    runAction(`shot-${cell}`, async () => {
      const result = await api.shot(mesaId, cell);
      const label = result.result === "WIN" ? "Victoria" : result.result === "SUNK" ? "Hundido" : result.hit ? "Impacto" : "Agua";
      setShotMessage(`${cell}: ${label}`);
      return api.table(mesaId);
    }), [mesaId, runAction]);

  const handleLeave = () =>
    runAction("leave", async () => {
      await api.leaveTable(mesaId);
      joined.current = false;
      router.push("/");
    });

  const handleSendChat = async () => {
    const content = chatDraft.trim();
    if (!content || chatSendingRef.current) return;
    chatSendingRef.current = true;
    setSendingChat(true);
    setError(null);
    try {
      const message = await api.chat(mesaId, content);
      setChatMessages((current) => appendChatMessage(current, message));
      setChatDraft(current => current.trim() === content ? "" : current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el mensaje");
    } finally {
      chatSendingRef.current = false;
      setSendingChat(false);
    }
  };

  if (loading) return <LoadingState title="Cargando mesa" body="Preparando el tablero..." />;
  if (!table) return <ShellMessage title="Mesa no disponible" body={error ?? "Regresa al lobby y vuelve a intentarlo."} />;

  return (
    <TableSurface
      table={table}
      connected={connected}
      busy={busy}
      sendingChat={sendingChat}
      error={error}
      shotMessage={shotMessage}
      mySeat={mySeat}
      mySeatSnapshot={mySeatSnapshot}
      opponentSeat={opponentSeat}
      bothSeatsOccupied={bothSeatsOccupied}
      isActiveRound={isActiveRound}
      canTakeSeat={canTakeSeat}
      isMyTurn={isMyTurn}
      fleetSpec={fleetSpec}
      selectedShip={selectedShip}
      fleet={fleet}
      orientation={orientation}
      unplacedCount={unplacedCount}
      placementRemaining={placementRemaining}
      readyRemaining={readyRemaining}
      turnRemaining={turnRemaining}
      placementPreview={placementPreview}
      canPlaceShips={canPlaceShips}
      chatMessages={chatMessages}
      chatDraft={chatDraft}
      onBackToLobby={() => router.push("/")}
      onRefresh={() => { setError(null); void refreshTable(); }}
      onLeave={handleLeave}
      onSit={handleSit}
      onStand={handleStand}
      onReady={handleReady}
      onResign={handleResign}
      onRematch={handleRematch}
      onSetOrientation={() => setOrientation((current) => (current === "H" ? "V" : "H"))}
      onRandomFleet={handleRandomFleet}
      onClearFleet={handleClearFleet}
      onPlaceFleet={handlePlaceFleet}
      onPlaceSelectedShip={handlePlaceSelectedShip}
      onCellEnter={setHoverCell}
      onCellLeave={() => setHoverCell(null)}
      onSelectShip={setSelectedShipKey}
      onRemoveShip={handleRemoveShip}
      onShot={handleShot}
      onChatDraftChange={setChatDraft}
      onChatKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) void handleSendChat();
      }}
      onSendChat={handleSendChat}
      formatSeconds={formatSeconds}
    />
  );
}

function ShellMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto grid min-h-[calc(100dvh-180px)] max-w-lg place-items-center py-10">
      <GamePanel title={title} eyebrow="Mesa" tone="warning" className="nightly-frame-strong nightly-pop w-full">
        <p className="text-sm leading-6 text-night-muted">{body}</p>
      </GamePanel>
    </div>
  );
}

function seatByCode(table: TableSnapshot | null, seat: Seat) {
  if (!table) return null;
  return seat === "A" ? table.seatA : table.seatB;
}

function secondsRemaining(deadline: string | null, nowMs: number) {
  if (!deadline) return 0;
  return Math.max(0, Math.ceil((Date.parse(deadline) - nowMs) / 1000));
}

function formatSeconds(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
