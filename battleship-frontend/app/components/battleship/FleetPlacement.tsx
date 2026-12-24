"use client";

import { useEffect, useEffectEvent, useReducer, type ReactNode } from "react";
import { fleetTypes, type FleetShip } from "../../lib/fleet";
import {
  completedFleet,
  missingShips,
  placementPreview,
  placementReducer,
  startPlacement,
  type PlacementAction,
} from "../../lib/placement";
import type { ShipPlacement } from "../../lib/types";
import { GameButton, cn } from "../nightly/primitives";
import { PlacementBoard } from "./Board";
import { Countdown } from "./Countdown";

/** Sent this long before the deadline, so the server still gets it in time. */
const LAST_CALL_MS = 1500;

/** Placing the fleet, at a table and in practice. */
export function FleetPlacement({
  spec: firstSpec,
  initial,
  until = null,
  busy = false,
  problem,
  confirm = "Confirmar flota",
  aside,
  onConfirm,
}: {
  spec: FleetShip[];
  initial?: ShipPlacement[];
  /** When the time to place ends. */
  until?: number | null;
  busy?: boolean;
  problem?: string | null;
  confirm?: string;
  /** Other ways out of this screen. */
  aside?: ReactNode;
  onConfirm: (fleet: ShipPlacement[], completed: boolean) => void;
}) {
  const [state, dispatch] = useReducer(placementReducer, undefined, () => startPlacement(firstSpec, initial));
  const send = (action: PlacementAction) => { if (!busy) dispatch(action); };
  // Every update of the table brings its own copy of the ships. These are the ones being placed.
  const { spec, held } = state;
  const missing = missingShips(state);
  const reason = placementPreview(state)?.message;

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select, dialog")) return;
    if (event.key === "r" || event.key === "R") send({ type: "rotate" });
    if (event.key === "Escape") send({ type: "release" });
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  // The server replaces an unconfirmed fleet with a random one. What the person
  // already placed is kept and only the rest goes at random.
  const lastCall = useEffectEvent(() => {
    if (!busy) onConfirm(completedFleet(state), missing.length > 0);
  });
  useEffect(() => {
    if (until === null) return;
    const wait = until - LAST_CALL_MS - Date.now();
    if (wait < 0) return;
    const timer = setTimeout(() => lastCall(), wait);
    return () => clearTimeout(timer);
  }, [until]);

  return (
    <section className="placement" aria-labelledby="placement-title">
      <div className="placement-title">
        <h2 id="placement-title" className="font-display text-2xl leading-none sm:text-3xl">Coloca tu flota</h2>
        {until !== null && <Countdown until={until} announce className="text-2xl sm:text-3xl" />}
      </div>
      <div className="placement-board">
        <p className="sr-only">En el tablero, muévete con las flechas, coloca con Enter y gira con R.</p>
        <PlacementBoard
          state={state}
          onPress={(cell) => send({ type: "press", cell })}
          onPoint={(cell) => send({ type: "point", cell })}
        />
      </div>
      <div className="placement-tools">
        <div className="flex flex-wrap gap-2">
          <GameButton variant="secondary" onClick={() => send({ type: "rotate" })} disabled={!held} aria-keyshortcuts="R">Girar</GameButton>
          <GameButton variant="secondary" onClick={() => send({ type: "random" })}>Al azar</GameButton>
          <GameButton variant="ghost" onClick={() => send({ type: "clear" })} disabled={missing.length === spec.length}>Quitar todos</GameButton>
        </div>
        <ul className="placement-ships">
          {fleetTypes(spec).map((type) => {
            const left = type.ships.filter((ship) => missing.includes(ship));
            const chosen = held?.ship.size === type.size;
            return (
              <li key={type.size}>
                <button
                  type="button"
                  className="nightly-row"
                  aria-pressed={chosen}
                  disabled={!left.length}
                  onClick={() => send({ type: "choose", key: left[0].key })}
                >
                  <span>
                    {type.name}
                    <span className="block text-xs text-night-muted">
                      {left.length === 0 ? "Listo" : left.length === 1 ? "Falta 1" : `Faltan ${left.length}`}
                    </span>
                  </span>
                  <span className="fleet-bars" aria-hidden="true">
                    {type.ships.map((ship, index) => (
                      <span
                        key={ship.key}
                        data-sunk={index >= left.length || undefined}
                        style={{ "--size": type.size } as React.CSSProperties}
                      />
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="placement-hint">
          <strong role="status" className={cn("font-semibold", reason || problem ? "text-[#ffb3b8]" : "text-night-text")}>
            {reason ?? problem ?? (held
              ? `Sigue ${held.ship.name}, en ${held.orientation === "H" ? "horizontal" : "vertical"}.`
              : "Flota completa.")}
          </strong>{" "}
          {reason ? "Elige otra casilla o gira el barco."
            : held ? "Los barcos no pueden tocarse, ni en diagonal. Toca uno ya puesto para moverlo."
            : "Toca un barco para moverlo."}
        </p>
        <GameButton size="lg" className="w-full" pending={busy} disabled={missing.length > 0} onClick={() => onConfirm(state.fleet, false)}>
          {confirm}
        </GameButton>
        {aside}
      </div>
    </section>
  );
}
