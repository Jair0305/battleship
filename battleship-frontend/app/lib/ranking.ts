import type { RankingEntry, SessionUser } from "./types";

/** The server sends this many accounts at most. */
const PLACES = 50;

type Reader = Pick<SessionUser, "guest" | "usuarioId" | "rating" | "gamesPlayed"> | null;

export const isReader = (reader: Reader) => (entry: RankingEntry) => reader !== null && !reader.guest && entry.jugadorId === reader.usuarioId;

/** The first places, and the own one when it comes later. */
export function leaders(rows: RankingEntry[], reader: Reader, length: number) {
  const own = rows.findIndex(isReader(reader));
  return own < length ? rows.slice(0, length) : [...rows.slice(0, length), rows[own]];
}

/** What the whole table does not say to whoever comes after its last place. */
export function outsideNote(rows: RankingEntry[], reader: Reader) {
  if (!reader || reader.guest || !reader.gamesPlayed || rows.length < PLACES || rows.some(isReader(reader))) return null;
  return `Aquí salen los ${PLACES} primeros. Tu rating es ${reader.rating}.`;
}
