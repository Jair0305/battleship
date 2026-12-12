"use client";

import { memo, type KeyboardEvent } from "react";
import type { ChatMessage, SeatSnapshot, ShipKey, ShipPlacement, TableSnapshot } from "../../lib/types";
import { BoardGrid, PlacementBoard } from "./BattleshipBoard";
import { fleetToCells, type PlacementPreview } from "../../lib/fleet";
import {
  EndRoundBanner,
  SeatCard,
  ShotHistory,
  SpectatorBoards,
  StatusStrip,
  battleStateLabel,
  type Seat,
} from "./TableWidgets";
import { ErrorState, GameBadge, GameButton, GamePanel, type NightlyTone } from "../nightly/primitives";

type FleetShip = { key: ShipKey; name: string; size: number };

export function TableSurface({
  table,
  connected,
  busy,
  sendingChat,
  error,
  shotMessage,
  mySeat,
  mySeatSnapshot,
  opponentSeat,
  bothSeatsOccupied,
  isActiveRound,
  canTakeSeat,
  isMyTurn,
  fleetSpec,
  selectedShip,
  fleet,
  orientation,
  unplacedCount,
  placementRemaining,
  readyRemaining,
  turnRemaining,
  placementPreview,
  canPlaceShips,
  chatMessages,
  chatDraft,
  onBackToLobby,
  onRefresh,
  onLeave,
  onSit,
  onStand,
  onReady,
  onResign,
  onRematch,
  onSetOrientation,
  onRandomFleet,
  onClearFleet,
  onPlaceFleet,
  onPlaceSelectedShip,
  onCellEnter,
  onCellLeave,
  onSelectShip,
  onRemoveShip,
  onShot,
  onChatDraftChange,
  onChatKeyDown,
  onSendChat,
  formatSeconds,
}: {
  table: TableSnapshot;
  connected: boolean;
  busy: string | null;
  sendingChat: boolean;
  error: string | null;
  shotMessage: string | null;
  mySeat: Seat | null;
  mySeatSnapshot: SeatSnapshot | null;
  opponentSeat: SeatSnapshot | null | undefined;
  bothSeatsOccupied: boolean;
  isActiveRound: boolean;
  canTakeSeat: boolean;
  isMyTurn: boolean;
  fleetSpec: FleetShip[];
  selectedShip: FleetShip | undefined;
  fleet: ShipPlacement[];
  orientation: "H" | "V";
  unplacedCount: number;
  placementRemaining: number;
  readyRemaining: number;
  turnRemaining: number;
  placementPreview: PlacementPreview | null;
  canPlaceShips: boolean;
  chatMessages: ChatMessage[];
  chatDraft: string;
  onBackToLobby: () => void;
  onRefresh: () => void;
  onLeave: () => void;
  onSit: (seat: Seat) => void;
  onStand: () => void;
  onReady: () => void;
  onResign: () => void;
  onRematch: () => void;
  onSetOrientation: () => void;
  onRandomFleet: () => void;
  onClearFleet: () => void;
  onPlaceFleet: () => void;
  onPlaceSelectedShip: (cell: string) => void;
  onCellEnter: (cell: string) => void;
  onCellLeave: () => void;
  onSelectShip: (shipKey: ShipKey) => void;
  onRemoveShip: (shipKey: ShipKey) => void;
  onShot: (cell: string) => void;
  onChatDraftChange: (value: string) => void;
  onChatKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onSendChat: () => void;
  formatSeconds: (seconds: number) => string;
}) {
  return (
    <div className="min-h-[calc(100dvh-160px)] space-y-5 py-3">
      <div className="flex flex-col gap-3 border-b border-white/[0.09] pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <button type="button" onClick={onBackToLobby} className="nightly-segment mb-3 rounded-night-sm font-mono text-xs uppercase tracking-[0.18em] text-night-accent hover:text-night-accent-strong">
            Volver al lobby
          </button>
          <h1 className="truncate font-display text-3xl uppercase leading-none text-night-text sm:text-4xl">{table.nombre}</h1>
          <p className="mt-2 font-mono text-xs uppercase tracking-[0.16em] text-night-faint">
            {table.salaNombre} / Mesa #{table.id} / {battleStateLabel[table.estado] ?? table.estado}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GameBadge tone={connected ? "success" : "warning"} className={connected ? undefined : "animate-night-pulse"}>
            <span aria-hidden="true" className={connected ? "h-1.5 w-1.5 bg-night-success" : "h-1.5 w-1.5 bg-night-warning"} />
            {connected ? "Tiempo real" : "Reconectando"}
          </GameBadge>
          <GameButton variant="secondary" onClick={onRefresh}>Refrescar</GameButton>
          <GameButton variant="ghost" onClick={onLeave} disabled={busy === "leave"}>Salir</GameButton>
        </div>
      </div>

      {(error || shotMessage) && (
        <div className="nightly-enter pointer-events-none fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-xl space-y-2">
          {error && <ErrorState body={error} />}
          {shotMessage && (
            <div role="status" className="flex items-center justify-center gap-3 rounded-night-sm border border-night-signal/30 bg-[#0d1317] px-4 py-3 text-center font-mono text-xs uppercase tracking-[0.14em] text-night-text shadow-[0_14px_36px_rgba(0,0,0,0.5)]">
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-night-signal" />
              <span className="min-w-0 break-words">{shotMessage}</span>
            </div>
          )}
        </div>
      )}
      <EndRoundBanner table={table} mySeat={mySeat} onRematch={onRematch} onLeave={onLeave} busy={busy} />

      <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={isActiveRound ? "order-last min-w-0 space-y-4 lg:order-none" : "min-w-0 space-y-4"}>
          <Panel title="Asientos" eyebrow="Mesa">
            <div className="space-y-3">
              <SeatCard seat={table.seatA} canSit={canTakeSeat && !table.seatA.occupied} isMine={mySeat === "A"} busy={busy === "sit-A"} onSit={() => onSit("A")} />
              <SeatCard seat={table.seatB} canSit={canTakeSeat && !table.seatB.occupied} isMine={mySeat === "B"} busy={busy === "sit-B"} onSit={() => onSit("B")} />
            </div>
            <SeatActions
              mySeat={mySeat}
              mySeatSnapshot={mySeatSnapshot}
              bothSeatsOccupied={bothSeatsOccupied}
              isActiveRound={isActiveRound}
              readyRemaining={readyRemaining}
              busy={busy}
              onStand={onStand}
              onReady={onReady}
              onResign={onResign}
              onRematch={onRematch}
              formatSeconds={formatSeconds}
              table={table}
            />
          </Panel>

          <Panel title="Chat" eyebrow="Canal de mesa">
            <ChatPanel
              messages={chatMessages}
              draft={chatDraft}
              busy={sendingChat ? "chat" : null}
              onDraftChange={onChatDraftChange}
              onKeyDown={onChatKeyDown}
              onSend={onSendChat}
            />
          </Panel>
        </aside>

        <div className="min-w-0 space-y-4">
          <StatusStrip table={table} mySeat={mySeat} opponentName={opponentSeat?.displayName ?? null} readyRemaining={readyRemaining} turnRemaining={turnRemaining} formatSeconds={formatSeconds} />
          {canPlaceShips && (
            <PlacementPanel
              fleetSpec={fleetSpec}
              selectedShip={selectedShip}
              fleet={fleet}
              orientation={orientation}
              unplacedCount={unplacedCount}
              placementRemaining={placementRemaining}
              placementPreview={placementPreview}
              busy={busy}
              onSetOrientation={onSetOrientation}
              onRandomFleet={onRandomFleet}
              onClearFleet={onClearFleet}
              onPlaceFleet={onPlaceFleet}
              onPlaceSelectedShip={onPlaceSelectedShip}
              onCellEnter={onCellEnter}
              onCellLeave={onCellLeave}
              onSelectShip={onSelectShip}
              onRemoveShip={onRemoveShip}
              formatSeconds={formatSeconds}
            />
          )}
          {!canPlaceShips && <BoardsSection table={table} opponentSeat={opponentSeat} isMyTurn={isMyTurn} busy={busy !== null} onShot={onShot} />}
          <Panel title="Historial" eyebrow="Registro de disparos">
            <ShotHistory table={table} />
          </Panel>
        </div>
      </section>
    </div>
  );
}

function SeatActions({
  mySeat,
  mySeatSnapshot,
  bothSeatsOccupied,
  isActiveRound,
  readyRemaining,
  busy,
  onStand,
  onReady,
  onResign,
  onRematch,
  formatSeconds,
  table,
}: {
  mySeat: Seat | null;
  mySeatSnapshot: SeatSnapshot | null;
  bothSeatsOccupied: boolean;
  isActiveRound: boolean;
  readyRemaining: number;
  busy: string | null;
  onStand: () => void;
  onReady: () => void;
  onResign: () => void;
  onRematch: () => void;
  formatSeconds: (seconds: number) => string;
  table: TableSnapshot;
}) {
  return (
    <div className="mt-4 space-y-2">
      {mySeat ? (
        <>
          <div className="rounded-night-sm border border-night-accent/20 bg-night-accent/10 px-3 py-2 text-sm text-night-accent">Estas sentado en el asiento {mySeat}.</div>
          {table.readyDeadlineAt && !isActiveRound && (
            <div className={readyRemaining <= 5 ? "rounded-night-sm border border-night-danger/30 bg-night-danger/10 px-3 py-2 text-sm text-[#ffdadd]" : "rounded-night-sm border border-night-warning/30 bg-night-warning/10 px-3 py-2 text-sm text-night-warning"}>
              Esperando OK rival: {formatSeconds(readyRemaining)}
            </div>
          )}
          <GameButton variant="secondary" onClick={onStand} disabled={busy === "stand"} className="w-full">
            {isActiveRound ? "Rendirme y liberar asiento" : "Liberar asiento"}
          </GameButton>
        </>
      ) : (
        <div className="rounded-night-sm border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-night-muted">
          Elige un asiento libre para jugar. Si no te sientas, ves la mesa como espectador.
        </div>
      )}

      {mySeat && bothSeatsOccupied && !isActiveRound && !mySeatSnapshot?.ready && (
        <GameButton onClick={onReady} disabled={busy === "ready"} className="w-full">Listo</GameButton>
      )}
      {mySeat && isActiveRound && (
        <GameButton variant="danger" onClick={onResign} disabled={busy === "resign"} className="w-full">Abandonar partida</GameButton>
      )}
      {mySeat && (table.estado === "FINISHED" || table.estado === "ABANDONED") && (
        <GameButton onClick={onRematch} disabled={busy === "rematch"} className="w-full">Pedir revancha</GameButton>
      )}
    </div>
  );
}

function ChatPanel({
  messages,
  draft,
  busy,
  onDraftChange,
  onKeyDown,
  onSend,
}: {
  messages: ChatMessage[];
  draft: string;
  busy: string | null;
  onDraftChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onSend: () => void;
}) {
  return (
    <>
      <div role="log" aria-label="Chat de mesa" className="h-44 space-y-2 overflow-y-auto rounded-night-sm border border-white/10 bg-[#090909]/70 p-3 text-sm [overflow-wrap:anywhere]">
        {messages.length === 0 ? (
          <div className="text-night-faint">Sin mensajes todavia</div>
        ) : (
          messages.map((message, index) => (
            <div key={`${message.receivedAt}-${index}`} className="rounded-night-sm border border-l-2 border-white/[0.07] border-l-night-accent/40 bg-[#141412] px-2.5 py-1.5">
              <span className="font-mono text-night-accent">{message.sender}: </span>
              <span className="text-night-text">{message.content}</span>
            </div>
          ))
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          aria-label="Mensaje de chat"
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={onKeyDown}
          className="nightly-input min-w-0 flex-1 text-sm"
          placeholder="Mensaje"
          maxLength={500}
        />
        <GameButton variant="secondary" onClick={onSend} disabled={busy === "chat" || !draft.trim()}>Enviar</GameButton>
      </div>
    </>
  );
}

function PlacementPanel({
  fleetSpec,
  selectedShip,
  fleet,
  orientation,
  unplacedCount,
  placementRemaining,
  placementPreview,
  busy,
  onSetOrientation,
  onRandomFleet,
  onClearFleet,
  onPlaceFleet,
  onPlaceSelectedShip,
  onCellEnter,
  onCellLeave,
  onSelectShip,
  onRemoveShip,
  formatSeconds,
}: {
  fleetSpec: FleetShip[];
  selectedShip: FleetShip | undefined;
  fleet: ShipPlacement[];
  orientation: "H" | "V";
  unplacedCount: number;
  placementRemaining: number;
  placementPreview: PlacementPreview | null;
  busy: string | null;
  onSetOrientation: () => void;
  onRandomFleet: () => void;
  onClearFleet: () => void;
  onPlaceFleet: () => void;
  onPlaceSelectedShip: (cell: string) => void;
  onCellEnter: (cell: string) => void;
  onCellLeave: () => void;
  onSelectShip: (shipKey: ShipKey) => void;
  onRemoveShip: (shipKey: ShipKey) => void;
  formatSeconds: (seconds: number) => string;
}) {
  return (
    <Panel title="Colocar flota" eyebrow="Preparacion" tone="signal">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-night-sm border border-white/10 bg-[#090909]/70 px-3 py-2 text-sm">
        <span className={unplacedCount === 0 ? "text-night-success" : "text-night-muted"}>{unplacedCount === 0 ? "Flota completa" : `${unplacedCount} barcos pendientes`}</span>
        <span className={placementRemaining <= 10 ? "font-mono font-semibold tabular-nums text-night-danger" : "font-mono tabular-nums text-night-accent"}>
          Colocacion: {formatSeconds(placementRemaining)}
        </span>
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,484px)_minmax(0,1fr)]">
        <PlacementBoard
          ships={fleetToCells(fleet)}
          preview={placementPreview}
          onCellClick={onPlaceSelectedShip}
          onCellEnter={onCellEnter}
          onCellLeave={onCellLeave}
        />
        <div className="space-y-3">
          <fieldset className="flex min-w-0 flex-wrap gap-2" disabled={busy !== null} aria-label="Acciones de flota">
            <GameButton variant="secondary" onClick={onSetOrientation}>Rotar {orientation === "H" ? "Horizontal" : "Vertical"}</GameButton>
            <GameButton variant="secondary" onClick={onRandomFleet}>Aleatorizar</GameButton>
            <GameButton variant="ghost" onClick={onClearFleet}>Limpiar</GameButton>
            <GameButton onClick={onPlaceFleet} disabled={busy === "ships" || fleet.length !== fleetSpec.length}>Confirmar flota</GameButton>
          </fieldset>
          <fieldset disabled={busy !== null} className="grid min-w-0 gap-2 sm:grid-cols-2" aria-label="Barcos disponibles">
            {fleetSpec.map((ship) => {
              const placed = fleet.find((item) => item.key === ship.key);
              const selected = selectedShip?.key === ship.key;
              return (
                <div
                  key={ship.key}
                  className={`nightly-row rounded-night-sm border px-3 py-2 text-sm ${
                    selected ? "border-night-accent/50 bg-night-accent/10" : placed ? "border-night-success/30 bg-night-success/10" : "border-white/10 bg-[#090909]/70 hover:border-white/20"
                  }`}
                >
                  <button type="button" aria-pressed={selected} onClick={() => onSelectShip(ship.key)} className="flex w-full items-center justify-between gap-3 rounded-night-sm text-left">
                    <span className="font-medium text-night-text">{ship.name}</span>
                    <span className="flex gap-1" aria-label={`${ship.size} casillas`}>
                      {Array.from({ length: ship.size }, (_, index) => (
                        <span key={index} className={`h-2 w-2 border ${placed ? "border-night-success/60 bg-night-success/30" : "border-night-signal/50 bg-night-signal/20"}`} />
                      ))}
                    </span>
                  </button>
                  <div className="mt-1 font-mono text-xs text-night-faint">
                    {placed ? `${placed.orientation === "H" ? "Horizontal" : "Vertical"} - ${placed.cells.join(", ")}` : "Sin colocar"}
                  </div>
                  {placed && (
                    <button type="button" onClick={() => onRemoveShip(ship.key)} className="nightly-segment mt-2 rounded-night-sm font-mono text-xs uppercase tracking-[0.16em] text-night-accent hover:text-night-accent-strong">
                      Mover
                    </button>
                  )}
                </div>
              );
            })}
          </fieldset>
        </div>
      </div>
    </Panel>
  );
}

const BoardsSection = memo(function BoardsSection({
  table,
  opponentSeat,
  isMyTurn,
  busy,
  onShot,
}: {
  table: TableSnapshot;
  opponentSeat: SeatSnapshot | null | undefined;
  isMyTurn: boolean;
  busy: boolean;
  onShot: (cell: string) => void;
}) {
  if (!table.privateView) return <SpectatorBoards table={table} />;
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
      <Panel title="Tu tablero" eyebrow="Flota propia" tone="signal">
        <BoardGrid
          title={table.seatA.jugadorId === table.privateView.myJugadorId ? table.seatA.displayName ?? "Jugador A" : table.seatB.displayName ?? "Jugador B"}
          ships={table.privateView.ownShips}
          shots={table.privateView.ownReceivedShots}
        />
      </Panel>
      <Panel
        title="Tablero rival"
        eyebrow="Radar"
        className="order-first md:order-none"
        tone={isMyTurn ? "accent" : "rival"}
        action={isMyTurn ? <GameBadge tone="accent">Tu turno</GameBadge> : undefined}
      >
        <BoardGrid
          title={opponentSeat?.displayName ?? "Rival"}
          ships={revealedOpponentShips(table)}
          shots={table.privateView.targetShots}
          canShoot={isMyTurn && !busy}
          disabledReason={isMyTurn ? busy ? "Enviando…" : null : table.estado === "IN_PROGRESS" ? "Espera tu turno" : "Fuera de partida"}
          onCellClick={onShot}
        />
      </Panel>
    </div>
  );
});

function Panel({
  title,
  eyebrow,
  className,
  tone,
  action,
  children,
}: {
  title: string;
  eyebrow?: string;
  className?: string;
  tone?: NightlyTone;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <GamePanel title={title} eyebrow={eyebrow ?? "Battleship"} tone={tone} action={action} className={className}>
      {children}
    </GamePanel>
  );
}

function revealedOpponentShips(table: TableSnapshot) {
  const view = table.privateView;
  if (!view) return {};
  const opponent = view.mySeat === "A" ? table.seatB : table.seatA;
  return opponent.jugadorId ? table.privateView?.revealedShips[String(opponent.jugadorId)] ?? {} : {};
}
