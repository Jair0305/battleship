import { FLEET, type SeatSnapshot, type ShotSnapshot, type TableSnapshot } from "../app/lib/types";

/* Tables as the server tells them, for the tests. */

export const NOON = Date.parse("2026-01-01T12:00:00Z");
export const at = (seconds: number) => new Date(NOON + seconds * 1000).toISOString();

export const ALBA = 1;
export const BRUNO = 2;
const NAMES: Record<number, string> = { [ALBA]: "alba", [BRUNO]: "bruno" };

export function seat(name: "A" | "B", id: number | null, ready = false): SeatSnapshot {
  return { seat: name, jugadorId: id, displayName: id === null ? null : NAMES[id], guest: true, rating: null, ready, occupied: id !== null };
}

/** An empty table and whatever the test changes. */
export function table(changes: Partial<TableSnapshot> = {}): TableSnapshot {
  return {
    id: 7,
    salaId: 1,
    salaNombre: "Sala 1",
    nombre: "Mesa 3",
    estado: "WAITING_FOR_PLAYERS",
    serverNow: at(0),
    readyDeadlineAt: null,
    placementDeadlineAt: null,
    turnDeadlineAt: null,
    ruleset: "CLASSIC",
    fleetSpec: FLEET,
    seatA: seat("A", null),
    seatB: seat("B", null),
    mySeat: null,
    spectators: 0,
    partidaId: null,
    turnoActualJugadorId: null,
    ganadorId: null,
    rematchA: false,
    rematchB: false,
    privateView: null,
    spectatorView: null,
    ...changes,
  };
}

export function shot(by: number, cell: string, resultado = "MISS", automatic = false): ShotSnapshot {
  return {
    atacanteId: by,
    defensorId: by === ALBA ? BRUNO : ALBA,
    posicion: cell,
    acierto: resultado !== "MISS",
    resultado,
    barcoHundido: resultado === "SUNK" || resultado === "WIN" ? "cruiser_2" : null,
    automatic,
    reason: automatic ? "SHOT_TIMEOUT" : "MANUAL",
    ts: at(0),
  };
}

/** alba, in seat A, plays against bruno. */
export function playing(history: ShotSnapshot[] = [], changes: Partial<TableSnapshot> = {}): TableSnapshot {
  return table({
    estado: "IN_PROGRESS",
    partidaId: 40,
    mySeat: "A",
    seatA: seat("A", ALBA),
    seatB: seat("B", BRUNO),
    turnoActualJugadorId: ALBA,
    participants: [
      { seat: "A", jugadorId: ALBA, displayName: "alba" },
      { seat: "B", jugadorId: BRUNO, displayName: "bruno" },
    ],
    privateView: {
      role: "PLAYER",
      mySeat: "A",
      myJugadorId: ALBA,
      ownShips: { A1: "boat_1" },
      ownReceivedShots: { A1: "SUNK" },
      targetShots: { C7: "HIT" },
      ownShipsPlaced: true,
      opponentShipsPlaced: true,
      revealedShips: {},
      history,
    },
    ...changes,
  });
}

/** The same match for somebody who only watches. */
export function watched(history: ShotSnapshot[] = [], changes: Partial<TableSnapshot> = {}): TableSnapshot {
  return playing(history, {
    mySeat: null,
    privateView: null,
    spectatorView: { players: {}, publicShots: { [ALBA]: { A1: "SUNK" }, [BRUNO]: { C7: "HIT" } }, revealedShips: {}, history },
    ...changes,
  });
}
