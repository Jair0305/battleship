import { countShots, describeShot, type BattleLine, type SeenShot } from "./battle";
import type { CellShot, LobbySnapshot, SeatSnapshot, TableSnapshot } from "./types";

export type Seat = "A" | "B";

const SEATS: Seat[] = ["A", "B"];

export function isPlaying({ estado }: TableSnapshot) {
  return estado === "PLACING_SHIPS" || estado === "READY_TO_START" || estado === "IN_PROGRESS";
}

/** A finished match that is still on the table. */
export function isOver({ estado, partidaId }: TableSnapshot) {
  return partidaId !== null && (estado === "FINISHED" || estado === "ABANDONED");
}

const seatOf = (table: TableSnapshot, seat: Seat) => (seat === "A" ? table.seatA : table.seatB);
const nameOf = (seat: SeatSnapshot) => seat.displayName ?? "Alguien";

/** Where somebody could sit right now. */
export function freeSeat(table: TableSnapshot) {
  return isPlaying(table) ? null : SEATS.find((seat) => !seatOf(table, seat).occupied) ?? null;
}

export function seatedNames(table: TableSnapshot) {
  return SEATS.map((seat) => seatOf(table, seat)).filter((seat) => seat.occupied).map(nameOf);
}

/** Who sits in front of the person looking, if both are seated. */
export function rivalSeat(table: TableSnapshot) {
  if (!table.mySeat) return null;
  const rival = seatOf(table, table.mySeat === "A" ? "B" : "A");
  return rival.occupied ? rival : null;
}

/* ---------- What the page knows about the table ---------- */

export type TableState = {
  table: TableSnapshot;
  /** The server's clock minus this device's, in milliseconds. */
  offset: number;
  /** What last happened with the seats. */
  news: string | null;
  /** Why the last action failed. */
  problem: string | null;
  /** When it failed, if the server could not be reached. That problem is over once it answers again. */
  lostAt: number | null;
};

export type TableEvent =
  | { type: "snapshot"; table: TableSnapshot; at: number }
  | { type: "problem"; problem: string | null; lostAt?: number };

/** An answer that comes sooner after the failure leaves its message there, so it can be read. */
const READING_MS = 2_000;

export type Arrival = { table: TableSnapshot; at: number; problem?: string | null };

export function startTable({ table, at, problem = null }: Arrival): TableState {
  return { table, offset: Date.parse(table.serverNow) - at, news: null, problem, lostAt: null };
}

export function tableReducer(state: TableState, event: TableEvent): TableState {
  if (event.type === "problem") return { ...state, problem: event.problem, lostAt: event.lostAt ?? null };
  const { table } = event;
  const before = state.table;
  // Answers may arrive out of order: an old one never undoes a newer one.
  if (Date.parse(table.serverNow) < Date.parse(before.serverNow)) return state;
  const reseated = before.mySeat !== table.mySeat
    || before.partidaId !== table.partidaId
    || rivalSeat(before)?.jugadorId !== rivalSeat(table)?.jugadorId;
  const moved = reseated || before.estado !== table.estado || history(before).length !== history(table).length;
  const solved = moved || (state.lostAt !== null && event.at - state.lostAt >= READING_MS);
  return {
    table,
    offset: clockOffset(state.offset, Date.parse(table.serverNow) - event.at),
    news: reseated ? seatNews(before, table) : state.news,
    problem: solved ? null : state.problem,
    lostAt: solved ? null : state.lostAt,
  };
}

/**
 * An answer takes a moment to arrive, so every measure falls a little short and the largest is the best one.
 * Unless the clock of the device was changed.
 */
function clockOffset(known: number, measured: number) {
  return measured > known || known - measured > 2_000 ? measured : known;
}

/** When something ends, on the clock of this device. */
export function untilOf({ table, offset }: TableState) {
  const deadline = table.turnDeadlineAt ?? table.placementDeadlineAt ?? table.readyDeadlineAt;
  return deadline ? Date.parse(deadline) - offset : null;
}

function seatNews(before: TableSnapshot, after: TableSnapshot) {
  if (isPlaying(after) || isOver(after)) return null;
  const late = before.readyDeadlineAt && Date.parse(after.serverNow) >= Date.parse(before.readyDeadlineAt);
  if (before.mySeat && !after.mySeat) {
    return late ? "No confirmaste a tiempo y perdiste tu lugar." : "Ya no tienes lugar en esta mesa.";
  }
  const gone = rivalSeat(before);
  if (!gone || rivalSeat(after)) return null;
  return late && !gone.ready ? `${nameOf(gone)} no confirmó a tiempo.` : `${nameOf(gone)} se fue de la mesa.`;
}

/* ---------- The match on the table ---------- */

export type MatchSide = {
  id: number | null;
  name: string;
  /** Known ships: cell → ship key. */
  ships: Record<string, string>;
  /** Shots it received. */
  shots: Record<string, CellShot>;
  last: string | null;
  /** How many shots it made. */
  fired: number;
  /** Turns it let pass in a row until now. */
  missed: number;
};

export type TableMatch = {
  watching: boolean;
  rival: MatchSide;
  /** The person looking or, for somebody who only watches, the second player. */
  own: MatchSide;
  shots: SeenShot[];
};

const history = (table: TableSnapshot) => (table.privateView ?? table.spectatorView)?.history ?? [];

export function readMatch(table: TableSnapshot): TableMatch {
  const mine = table.privateView;
  const shots = history(table);
  const revealed = (mine ?? table.spectatorView)?.revealedShips ?? {};
  const players = playersOf(table);
  const me = mine?.myJugadorId;
  const second = players.find((player) => player.id === me) ?? players[1];
  const first = players.find((player) => player !== second);
  const seen = (id: number) => (id === me ? null : players.find((player) => player.id === id)?.name ?? "Tu rival");

  const side = (player: { id: number; name: string } | undefined): MatchSide => {
    const id = player?.id ?? null;
    const made = shots.filter((shot) => shot.atacanteId === id);
    const own = mine && id === me;
    return {
      id,
      name: player?.name ?? "Tu rival",
      ships: own ? mine.ownShips : revealed[String(id)] ?? {},
      shots: (own ? mine.ownReceivedShots : mine ? mine.targetShots : table.spectatorView?.publicShots[String(id)]) ?? {},
      last: shots.findLast((shot) => shot.defensorId === id)?.posicion ?? null,
      fired: made.length,
      missed: made.length - 1 - made.findLastIndex((shot) => !shot.automatic),
    };
  };

  return {
    watching: !mine,
    rival: side(first),
    own: side(second),
    shots: shots.map((shot) => ({
      by: seen(shot.atacanteId),
      at: seen(shot.defensorId),
      cell: shot.posicion,
      result: shot.resultado === "WIN" ? "SUNK" : shot.resultado as CellShot,
      ship: shot.barcoHundido,
      automatic: shot.automatic,
      final: shot.resultado === "WIN",
    })),
  };
}

/** Those who play the match, also after leaving the table. */
function playersOf(table: TableSnapshot) {
  if (table.participants?.length) {
    return table.participants.map(({ jugadorId, displayName }) => ({ id: jugadorId, name: displayName }));
  }
  return [table.seatA, table.seatB]
    .filter((seat) => seat.jugadorId !== null)
    .map((seat) => ({ id: seat.jugadorId!, name: nameOf(seat) }));
}

export function isMyTurn(table: TableSnapshot) {
  return table.estado === "IN_PROGRESS" && table.privateView !== null
    && table.turnoActualJugadorId === table.privateView.myJugadorId;
}

const turnOf = (name: string) => `Turno de ${name}`;
const waitingFor = (name: string) => `Esperando a ${name}`;

/** What the marker says while the match is alive. */
export function matchStage(table: TableSnapshot, { watching, rival, own }: TableMatch) {
  if (table.estado !== "IN_PROGRESS") return watching ? "Colocan sus flotas" : waitingFor(rival.name);
  if (isMyTurn(table)) return "Tu turno";
  return turnOf(table.turnoActualJugadorId === own.id ? own.name : rival.name);
}

/** What happened last and what comes next. */
export function matchLine(
  table: TableSnapshot,
  match: TableMatch,
  { resigned = false, completed = false }: { resigned?: boolean; completed?: boolean } = {},
): BattleLine {
  const { watching, rival, own } = match;
  if (isOver(table)) {
    const news = howItEnded(table, match, resigned);
    return { news, next: rematchNews(table, match) };
  }
  const starts = !watching && table.turnoActualJugadorId === own.id
    ? "Empiezas tú."
    : `Empieza ${table.turnoActualJugadorId === own.id ? own.name : rival.name}.`;
  if (table.estado !== "IN_PROGRESS") {
    if (watching) return { news: starts };
    return { news: completed ? "Se acabó el tiempo. Lo que faltaba de tu flota quedó al azar." : "Tu flota está lista.", next: starts };
  }
  const last = match.shots[match.shots.length - 1];
  if (isMyTurn(table)) {
    if (!last) return { news: starts, next: `Toca una casilla del mar de ${rival.name}.` };
    if (own.missed >= 2) return { news: "Dejaste pasar dos turnos.", next: "Si dejas pasar este, pierdes la partida." };
  }
  return last ? describeShot(last) : { news: starts };
}

function howItEnded(table: TableSnapshot, { watching, rival, own, shots }: TableMatch, resigned: boolean) {
  if (table.estado !== "ABANDONED") return shots.length ? describeShot(shots[shots.length - 1]).news : "La partida terminó.";
  const loser = table.ganadorId === own.id ? rival : own;
  if (loser === own && !watching) {
    return own.missed >= 2 && !resigned ? "Dejaste pasar tres turnos seguidos." : "Te rendiste.";
  }
  if (!isSeated(table, loser)) return `${loser.name} se fue de la mesa.`;
  return loser.missed >= 2 ? `${loser.name} dejó de tirar.` : `${loser.name} se rindió.`;
}

function rematchNews(table: TableSnapshot, { watching, rival }: TableMatch) {
  if (watching) return undefined;
  if (!isSeated(table, rival)) {
    const left = table.estado === "ABANDONED" && table.ganadorId !== rival.id;
    return left ? undefined : `${rival.name} ya se fue de la mesa.`;
  }
  const { mine, theirs } = rematchVotes(table);
  if (mine) return `${waitingFor(rival.name)} para la revancha.`;
  return theirs ? `${rival.name} quiere la revancha.` : undefined;
}

const isSeated = (table: TableSnapshot, { id }: MatchSide) => table.seatA.jugadorId === id || table.seatB.jugadorId === id;

export function rematchVotes({ mySeat, rematchA, rematchB }: TableSnapshot) {
  return mySeat === "B" ? { mine: rematchB, theirs: rematchA } : { mine: rematchA, theirs: rematchB };
}

export type MatchResult = { title: string; detail: string; outcome: "win" | "loss" | "neutral" };

/** `rating` is what the match changed, or null if it did not count. */
export function matchResult(table: TableSnapshot, { watching, rival, own }: TableMatch, rating: number | null): MatchResult {
  const won = table.ganadorId === own.id;
  if (watching) {
    const winner = won ? own : rival;
    const shots = winner.fired ? ` con ${countShots(winner.fired)}` : "";
    return { title: "Final", detail: `Ganó ${winner.name}${shots}`, outcome: "neutral" };
  }
  const shots = countShots(own.fired);
  return {
    title: won ? "Ganaste" : "Perdiste",
    // Where both do not fit in a line, it breaks after the comma.
    detail: rating === null ? shots : `${shots}, ${rating < 0 ? "−" : "+"}${Math.abs(rating)}\u00a0de\u00a0rating`,
    outcome: won ? "win" : "loss",
  };
}


/** For the browser tab, so it can be followed from another one. */
export function tableTitle(table: TableSnapshot, match: TableMatch | null) {
  if (!match) {
    if (!table.mySeat) return null;
    return rivalSeat(table) ? "Ya hay rival" : "Esperando rival";
  }
  if (isOver(table)) {
    const { title } = matchResult(table, match, null);
    return match.watching ? `Ganó ${table.ganadorId === match.own.id ? match.own.name : match.rival.name}` : title;
  }
  if (table.privateView && !table.privateView.ownShipsPlaced) return "Coloca tu flota";
  return matchStage(table, match);
}

/* ---------- Seen from outside ---------- */

/** For somebody who follows a link to the table and has not come in yet. */
export function invitation(table: TableSnapshot) {
  const place = `${table.nombre}, ${table.salaNombre}`;
  const [one, other] = seatedNames(table);
  if (other) return `${one} y ${other} ya están en ${place}. Entra para ver su partida.`;
  if (!one) return `${place}, sin nadie todavía.`;
  return isOver(table) ? `${one} está en ${place}. Hay un lugar libre.` : `${one} espera rival en ${place}.`;
}

export type LobbyRow = {
  id: number;
  who: string;
  where: string;
  action: "Volver" | "Entrar" | "Ver";
  /** Completes the action for whoever does not see the row. */
  about: string;
};

/** One list with the tables of every room: first yours, then those where somebody waits. */
export function lobbyRows({ salas }: LobbySnapshot): LobbyRow[] {
  return salas
    .flatMap((sala) => sala.mesas)
    .filter((table) => seatedNames(table).length > 0)
    .sort((left, right) => lobbyOrder(left) - lobbyOrder(right))
    .map(lobbyRow);
}

function lobbyOrder(table: TableSnapshot) {
  if (table.mySeat) return 0;
  return freeSeat(table) && !isOver(table) ? 1 : 2;
}

/** Whoever stays alone at a finished match looks at the result and does not wait for anybody. */
function lobbyRow(table: TableSnapshot): LobbyRow {
  const [one, other] = seatedNames(table);
  const over = isOver(table);
  const stage = isPlaying(table) ? "en juego" : over ? "partida terminada" : "por empezar";
  const row = { id: table.id, where: other || over ? `${table.salaNombre}, ${stage}` : table.salaNombre };
  if (table.mySeat) {
    const rival = rivalSeat(table);
    const alone = over ? "Tu mesa" : "Esperas rival";
    const who = !rival ? alone : isPlaying(table) ? `Juegas contra ${nameOf(rival)}` : `${nameOf(rival)} está en tu mesa`;
    return { ...row, who, action: "Volver", about: "a tu mesa" };
  }
  return other
    ? { ...row, who: `${one} contra ${other}`, action: "Ver", about: `la partida de ${one} contra ${other}` }
    : { ...row, who: over ? `Mesa de ${one}` : `${one} espera rival`, action: "Entrar", about: `a la mesa de ${one}` };
}

/** The match this person is playing now, at any table. */
export function runningMatch({ salas }: LobbySnapshot) {
  return salas.flatMap((sala) => sala.mesas).find((table) => table.mySeat && isPlaying(table)) ?? null;
}
