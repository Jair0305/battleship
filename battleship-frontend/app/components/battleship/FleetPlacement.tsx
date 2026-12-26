"use client";

import { useEffect, useEffectEvent, useReducer, type CSSProperties, type ReactNode } from "react";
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
import { playAll } from "../../sound";
import { placementCues } from "../../sound/cues";
import { Button, cx } from "../ui";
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
  chat,
  onConfirm,
}: {
  spec: FleetShip[];
  initial?: ShipPlacement[];
  /** When the time to place ends. */
  until?: number | null;
  busy?: boolean;
  problem?: string | null;
  confirm?: string;
  /** Other ways out of this screen, after a few words about the match. */
  aside?: ReactNode;
  /** Below everything else, as wide as the board where there is nothing beside it. */
  chat?: ReactNode;
  onConfirm: (fleet: ShipPlacement[], completed: boolean) => void;
}) {
  const [state, dispatch] = useReducer(placementReducer, undefined, () => startPlacement(firstSpec, initial));
  const send = (action: PlacementAction) => {
    if (busy) return;
    playAll(placementCues(state, action));
    dispatch(action);
  };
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
        <h2 id="placement-title" className="text-title wide:text-title-lg">Coloca tu flota</h2>
        {until !== null && <Countdown until={until} announce className="text-score" />}
      </div>
      <div>
        <p className="sr-only">En el tablero, muévete con las flechas, coloca con Enter y gira con R.</p>
        <PlacementBoard
          state={state}
          onPress={(cell) => send({ type: "press", cell })}
          onPoint={(cell) => send({ type: "point", cell })}
        />
      </div>
      <div className="placement-tools">
        <div className="flex flex-wrap gap-2 wide:gap-3">
          <Button onClick={() => send({ type: "rotate" })} disabled={!held} aria-keyshortcuts="R">Girar</Button>
          <Button onClick={() => send({ type: "random" })}>Al azar</Button>
          <Button variant="ghost" onClick={() => send({ type: "clear" })} disabled={missing.length === spec.length} className="-mr-4">Quitar todos</Button>
        </div>
        <ul className="placement-ships">
          {fleetTypes(spec).map((type) => {
            const left = type.ships.filter((ship) => missing.includes(ship));
            const chosen = held?.ship.size === type.size;
            return (
              <li key={type.size}>
                <button
                  type="button"
                  aria-pressed={chosen}
                  disabled={!left.length}
                  onClick={() => send({ type: "choose", key: left[0].key })}
                  className={cx(
                    "flex w-full items-center justify-between gap-2 rounded-control text-left transition-colors duration-fast disabled:text-subtle",
                    chosen ? "bg-surface font-semibold" : "can-hover:bg-surface pressed:bg-raised",
                  )}
                >
                  <span className="text-small leading-tight wide:text-body">
                    {type.name}{" "}
                    <span className="sr-only">{left.length === 0 ? "Listo" : left.length === 1 ? "Falta 1" : `Faltan ${left.length}`}</span>
                  </span>
                  <span className="fleet-type" aria-hidden="true" style={{ "--size": type.size } as CSSProperties}>
                    {type.ships.map((ship, index) => <span key={ship.key} data-placed={index < type.ships.length - left.length || undefined} />)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="placement-hint text-small">
          <strong role="status" className={cx("font-semibold", (reason || problem) && "text-danger")}>
            {reason ?? problem ?? (held
              ? `Sigue ${held.ship.name}, en ${held.orientation === "H" ? "horizontal" : "vertical"}.`
              : "Flota completa.")}
          </strong>{" "}
          <span className="text-subtle">
            {reason ? "Elige otra casilla o gira el barco."
              : !held ? "Toca un barco para moverlo."
              : state.fleet.length ? "Toca uno ya puesto para moverlo."
              : "Los barcos no pueden tocarse, ni en diagonal."}
          </span>
        </p>
        <Button variant="primary" size="lg" wide pending={busy} disabled={missing.length > 0} onClick={() => onConfirm(state.fleet, false)}>
          {confirm}
        </Button>
        {aside && <div className="flex min-w-0 items-center justify-between gap-4">{aside}</div>}
      </div>
      {chat && <div className="placement-chat">{chat}</div>}
    </section>
  );
}
