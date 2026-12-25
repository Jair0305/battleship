import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  freeSeat,
  invitation,
  isMyTurn,
  isOver,
  lobbyRows,
  matchLine,
  matchResult,
  matchStage,
  readMatch,
  runningMatch,
  startTable,
  tableReducer,
  tableTitle,
  untilOf,
} from "../app/lib/table";
import { FLEET, type LobbySnapshot, type SeatSnapshot, type ShotSnapshot, type TableSnapshot } from "../app/lib/types";

const NOON = Date.parse("2026-01-01T12:00:00Z");
const at = (seconds: number) => new Date(NOON + seconds * 1000).toISOString();

const ALBA = 1;
const BRUNO = 2;
const NAMES: Record<number, string> = { [ALBA]: "alba", [BRUNO]: "bruno" };

function seat(name: "A" | "B", id: number | null, ready = false): SeatSnapshot {
  return { seat: name, jugadorId: id, displayName: id === null ? null : NAMES[id], guest: true, rating: null, ready, occupied: id !== null };
}

/** An empty table and whatever the test changes. */
function table(changes: Partial<TableSnapshot> = {}): TableSnapshot {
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

function shot(by: number, cell: string, resultado = "MISS", automatic = false): ShotSnapshot {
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
function playing(history: ShotSnapshot[] = [], changes: Partial<TableSnapshot> = {}): TableSnapshot {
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
function watched(history: ShotSnapshot[] = [], changes: Partial<TableSnapshot> = {}): TableSnapshot {
  return playing(history, {
    mySeat: null,
    privateView: null,
    spectatorView: { players: {}, publicShots: { [ALBA]: { A1: "SUNK" }, [BRUNO]: { C7: "HIT" } }, revealedShips: {}, history },
    ...changes,
  });
}

const line = (snapshot: TableSnapshot, how = {}) => {
  const { news, next } = matchLine(snapshot, readMatch(snapshot), how);
  return next ? `${news} ${next}` : news;
};
const result = (snapshot: TableSnapshot, rating: number | null = null) => {
  const { title, detail } = matchResult(snapshot, readMatch(snapshot), rating);
  return `${title}. ${detail}`;
};

test("an answer that arrives late does not undo a newer one", () => {
  const start = startTable({ table: playing([shot(ALBA, "C7", "HIT")], { serverNow: at(10) }), at: NOON });
  const old = tableReducer(start, { type: "snapshot", table: playing([], { serverNow: at(9) }), at: NOON });
  assert.equal(old, start);
  const next = playing([], { serverNow: at(11) });
  assert.equal(tableReducer(start, { type: "snapshot", table: next, at: NOON }).table, next);
});

test("the clock follows the server even if the device is wrong or the network slow", () => {
  // This device is five seconds behind, and the answer took 300 ms.
  const start = startTable({ table: playing([], { turnDeadlineAt: at(30) }), at: NOON - 5_000 + 300 });
  assert.equal(untilOf(start), NOON + 30_000 - 5_000 + 300);
  const faster = tableReducer(start, {
    type: "snapshot",
    table: playing([], { serverNow: at(1), turnDeadlineAt: at(30) }),
    at: NOON + 1_000 - 5_000 + 50,
  });
  assert.equal(untilOf(faster), NOON + 30_000 - 5_000 + 50);
  const slower = tableReducer(faster, {
    type: "snapshot",
    table: playing([], { serverNow: at(2), turnDeadlineAt: at(30) }),
    at: NOON + 2_000 - 5_000 + 900,
  });
  assert.equal(untilOf(slower), untilOf(faster));
  // The clock of the device was changed.
  const changed = tableReducer(slower, {
    type: "snapshot",
    table: playing([], { serverNow: at(3), turnDeadlineAt: at(30) }),
    at: NOON + 3_000 + 60_000,
  });
  assert.equal(untilOf(changed), NOON + 30_000 + 60_000);
  assert.equal(untilOf(startTable({ table: table(), at: NOON })), null);
});

test("a problem stays until the table moves on", () => {
  const start = startTable({ table: playing([], { serverNow: at(0) }), at: NOON });
  const failed = tableReducer(start, { type: "problem", problem: "No es tu turno." });
  const same = tableReducer(failed, { type: "snapshot", table: playing([], { serverNow: at(1) }), at: NOON });
  assert.equal(same.problem, "No es tu turno.");
  const moved = tableReducer(same, { type: "snapshot", table: playing([shot(BRUNO, "A4")], { serverNow: at(2) }), at: NOON });
  assert.equal(moved.problem, null);
});

test("a lost connection stops being the problem once the server answers again", () => {
  const start = startTable({ table: playing([], { serverNow: at(0) }), at: NOON });
  const lost = tableReducer(start, { type: "problem", problem: "No hay conexión.", lostAt: NOON + 1_000 });
  const answered = (seconds: number) =>
    tableReducer(lost, { type: "snapshot", table: playing([], { serverNow: at(seconds) }), at: NOON + seconds * 1_000 });
  // It has to stay long enough to be read.
  assert.equal(answered(2).problem, "No hay conexión.");
  assert.deepEqual([answered(4).problem, answered(4).lostAt], [null, null]);
});

test("the seats tell who left and why", () => {
  const both = { mySeat: "A" as const, seatA: seat("A", ALBA, true), seatB: seat("B", BRUNO), readyDeadlineAt: at(15) };
  const start = startTable({ table: table({ ...both, estado: "PLAYERS_SEATED" }), at: NOON });
  const news = (after: Partial<TableSnapshot>, seconds: number) =>
    tableReducer(start, { type: "snapshot", table: table({ serverNow: at(seconds), ...after }), at: NOON }).news;
  assert.equal(news({ mySeat: "A", seatA: seat("A", ALBA) }, 5), "bruno se fue de la mesa.");
  assert.equal(news({ mySeat: "A", seatA: seat("A", ALBA) }, 16), "bruno no confirmó a tiempo.");
  assert.equal(news({ seatB: seat("B", BRUNO) }, 16), "No confirmaste a tiempo y perdiste tu lugar.");
  assert.equal(news({ seatB: seat("B", BRUNO) }, 5), "Ya no tienes lugar en esta mesa.");
  assert.equal(news({ ...both, estado: "PLACING_SHIPS", partidaId: 41 }, 5), null);
});

test("a player sees the rival first and their own fleet second", () => {
  const match = readMatch(playing([shot(ALBA, "C7", "HIT"), shot(ALBA, "C8"), shot(BRUNO, "A1", "SUNK")]));
  assert.equal(match.watching, false);
  assert.deepEqual(match.rival, {
    id: BRUNO, name: "bruno", ships: {}, shots: { C7: "HIT" }, last: "C8", fired: 1, missed: 0,
  });
  assert.deepEqual(match.own, {
    id: ALBA, name: "alba", ships: { A1: "boat_1" }, shots: { A1: "SUNK" }, last: "A1", fired: 2, missed: 0,
  });
  assert.deepEqual(match.shots.map(({ by, at: to }) => [by, to]), [[null, "bruno"], [null, "bruno"], ["bruno", null]]);
});

test("somebody watching sees both seas with their names", () => {
  const snapshot = watched([shot(ALBA, "C7", "HIT")]);
  const match = readMatch(snapshot);
  assert.deepEqual([match.watching, match.rival.name, match.own.name], [true, "alba", "bruno"]);
  assert.deepEqual([match.rival.shots, match.own.shots], [{ A1: "SUNK" }, { C7: "HIT" }]);
  assert.equal(matchStage(snapshot, match), "Turno de alba");
  assert.equal(line(snapshot), "alba dio en C7.");
  assert.equal(isMyTurn(snapshot), false);
  const placing = watched([], { estado: "PLACING_SHIPS" });
  assert.deepEqual([matchStage(placing, readMatch(placing)), line(placing)], ["Colocan sus flotas", "Empieza alba."]);
});

test("the line tells the last shot and what follows", () => {
  assert.equal(line(playing()), "Empiezas tú. Toca una casilla del mar de bruno.");
  assert.equal(line(playing([], { turnoActualJugadorId: BRUNO })), "Empieza bruno.");
  assert.equal(line(playing([shot(ALBA, "C7", "HIT")])), "Diste en C7. Tira otra vez.");
  assert.equal(line(playing([shot(BRUNO, "A4")])), "bruno tiró a A4: agua.");
  assert.equal(
    line(playing([shot(ALBA, "C7", "MISS", true), shot(BRUNO, "A4")])),
    "bruno tiró a A4: agua.",
  );
  assert.equal(
    line(playing([shot(ALBA, "C7", "MISS", true), shot(BRUNO, "A4"), shot(ALBA, "C9", "MISS", true), shot(BRUNO, "A5")])),
    "Dejaste pasar dos turnos. Si dejas pasar este, pierdes la partida.",
  );
  const ready = playing([], { estado: "PLACING_SHIPS", turnoActualJugadorId: BRUNO });
  assert.equal(line(ready), "Tu flota está lista. Empieza bruno.");
  assert.equal(line(ready, { completed: true }), "Se acabó el tiempo. Lo que faltaba de tu flota quedó al azar. Empieza bruno.");
});

test("the end says what happened, with the name of whoever already left", () => {
  const over = { turnoActualJugadorId: null };
  const won = playing([shot(ALBA, "C7", "WIN")], { ...over, estado: "FINISHED", ganadorId: ALBA });
  assert.equal(result(won, 16), "Ganaste. 1 tiro, +16\u00a0de\u00a0rating");
  assert.equal(line(won), "Hundiste el Crucero 2, el último barco.");
  const lost = playing([shot(BRUNO, "C7", "WIN")], { ...over, estado: "FINISHED", ganadorId: BRUNO });
  assert.equal(result(lost, -12), "Perdiste. Sin tiros, −12\u00a0de\u00a0rating");

  const resigned = playing([shot(ALBA, "C7")], { ...over, estado: "ABANDONED", ganadorId: ALBA });
  assert.equal(line(resigned), "bruno se rindió.");
  assert.equal(line({ ...resigned, seatB: seat("B", null) }), "bruno se fue de la mesa.");
  assert.equal(result({ ...resigned, seatB: seat("B", null) }), "Ganaste. 1 tiro");
  const silent = [shot(BRUNO, "A4", "MISS", true), shot(ALBA, "C7"), shot(BRUNO, "A5", "MISS", true), shot(ALBA, "C8")];
  assert.equal(line(playing(silent, { ...over, estado: "ABANDONED", ganadorId: ALBA })), "bruno dejó de tirar.");

  const mine = [shot(ALBA, "A4", "MISS", true), shot(BRUNO, "C7"), shot(ALBA, "A5", "MISS", true), shot(BRUNO, "C8")];
  const gaveUp = playing(mine, { ...over, estado: "ABANDONED", ganadorId: BRUNO });
  assert.equal(line(gaveUp), "Dejaste pasar tres turnos seguidos.");
  assert.equal(line(gaveUp, { resigned: true }), "Te rendiste.");
  assert.equal(line({ ...gaveUp, seatB: seat("B", null) }), "Dejaste pasar tres turnos seguidos. bruno ya se fue de la mesa.");
});

test("the rematch waits for both", () => {
  const over = { estado: "FINISHED" as const, turnoActualJugadorId: null, ganadorId: ALBA };
  const end = (changes: Partial<TableSnapshot>) => line(playing([shot(ALBA, "C7", "WIN")], { ...over, ...changes }));
  assert.match(end({ rematchA: true }), /Esperando a bruno para la revancha\.$/);
  assert.match(end({ rematchB: true }), /bruno quiere la revancha\.$/);
  assert.match(end({ seatB: seat("B", null) }), /bruno ya se fue de la mesa\.$/);
});

test("the browser tab tells the moment of the match", () => {
  const title = (snapshot: TableSnapshot) =>
    tableTitle(snapshot, snapshot.privateView || snapshot.spectatorView ? readMatch(snapshot) : null);
  assert.equal(title(table()), null);
  assert.equal(title(table({ mySeat: "A", seatA: seat("A", ALBA) })), "Esperando rival");
  assert.equal(title(table({ mySeat: "A", seatA: seat("A", ALBA), seatB: seat("B", BRUNO) })), "Ya hay rival");
  assert.equal(title(playing()), "Tu turno");
  assert.equal(title(playing([], { turnoActualJugadorId: BRUNO })), "Turno de bruno");
  const placing = playing([], { estado: "PLACING_SHIPS" });
  assert.equal(title({ ...placing, privateView: { ...placing.privateView!, ownShipsPlaced: false } }), "Coloca tu flota");
  assert.equal(title(placing), "Esperando a bruno");
  assert.equal(title(playing([], { estado: "FINISHED", ganadorId: BRUNO })), "Perdiste");
  assert.equal(title(watched([], { estado: "FINISHED", ganadorId: BRUNO })), "Ganó bruno");
});

test("a table with room has a free seat, except during a match", () => {
  assert.equal(freeSeat(table()), "A");
  assert.equal(freeSeat(table({ seatA: seat("A", ALBA) })), "B");
  assert.equal(freeSeat(playing()), null);
  assert.equal(freeSeat(playing([], { seatB: seat("B", null) })), null);
  const over = playing([], { estado: "ABANDONED", seatB: seat("B", null) });
  assert.deepEqual([isOver(over), freeSeat(over)], [true, "B"]);
  // Everybody left: the server keeps the state but there is no match any more.
  assert.equal(isOver({ ...over, partidaId: null }), false);
});

test("the lobby lists every table once, first those where somebody waits", () => {
  const waiting = table({ id: 1, seatA: seat("A", BRUNO) });
  const busy = playing([], { id: 2, mySeat: null, privateView: null, salaNombre: "Sala 2" });
  const empty = table({ id: 3 });
  const lobby = (mesas: TableSnapshot[]): LobbySnapshot => ({
    onlinePlayers: [],
    salas: mesas.map((mesa, index) => ({ id: index, nombre: mesa.salaNombre, disponible: true, onlinePlayers: 0, spectators: 0, mesas: [mesa] })),
  });
  const read = (mesas: TableSnapshot[]) => lobbyRows(lobby(mesas)).map(({ who, where, action }) => `${who} / ${where} / ${action}`);
  assert.deepEqual(read([empty, busy, waiting]), [
    "bruno espera rival / Sala 1 / Entrar",
    "alba contra bruno / Sala 2, en juego / Ver",
  ]);
  assert.deepEqual(read([waiting, playing()]), [
    "Juegas contra bruno / Sala 1, en juego / Volver",
    "bruno espera rival / Sala 1 / Entrar",
  ]);
  // Whoever stays at a finished match only looks at the result: nobody waits there.
  const over = { estado: "ABANDONED" as const, ganadorId: ALBA, seatB: seat("B", null) };
  assert.deepEqual(read([playing([], { ...over, mySeat: null }), waiting]), [
    "bruno espera rival / Sala 1 / Entrar",
    "Mesa de alba / Sala 1, partida terminada / Entrar",
  ]);
  assert.deepEqual(read([playing([], over)]), ["Tu mesa / Sala 1, partida terminada / Volver"]);
  assert.equal(runningMatch(lobby([waiting, busy])), null);
  assert.equal(runningMatch(lobby([waiting, playing()]))?.id, 7);
});

test("a link to a table says who is there", () => {
  assert.equal(invitation(table()), "Mesa 3, Sala 1, sin nadie todavía.");
  assert.equal(invitation(table({ seatB: seat("B", BRUNO) })), "bruno espera rival en Mesa 3, Sala 1.");
  assert.equal(invitation(playing()), "alba y bruno ya están en Mesa 3, Sala 1. Entra para ver su partida.");
  const over = playing([], { estado: "FINISHED", ganadorId: ALBA, seatB: seat("B", null) });
  assert.equal(invitation(over), "alba está en Mesa 3, Sala 1. Hay un lugar libre.");
});
