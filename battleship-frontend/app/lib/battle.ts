import { shipName, shipWithArticle } from "./fleet";
import type { CellShot } from "./types";

/** A shot told to whoever is looking at the screen. */
export type SeenShot = {
  /** Who shot; null when it was the person looking. */
  by: string | null;
  /** Whose fleet it went to; null when it was theirs. */
  at: string | null;
  cell: string;
  result: CellShot;
  /** Key of the ship it sank. */
  ship: string | null;
  /** Fired by the server when time ran out. */
  automatic?: boolean;
  /** It sank the last ship. */
  final?: boolean;
};

/** What the line under the boards says: the news first, then what follows. */
export type BattleLine = { news: string; next?: string };

export function describeShot(shot: SeenShot): BattleLine {
  if (shot.automatic) {
    return {
      news: shot.by ? `A ${lowerArticle(shot.by)} se le acabó el tiempo.` : "Se acabó tu tiempo.",
      next: `Tiro automático a ${shot.cell}: ${shotResult(shot).toLowerCase()}.`,
    };
  }
  if (!shot.by) {
    if (shot.result === "MISS") return { news: `Tiraste a ${shot.cell}: agua.` };
    if (shot.final) return { news: `Hundiste ${sunk(shot)}, el último barco.` };
    return { news: shot.result === "SUNK" ? `Hundiste ${sunk(shot)}.` : `Diste en ${shot.cell}.`, next: "Tira otra vez." };
  }
  if (shot.result === "MISS") return { news: `${shot.by} tiró a ${shot.cell}: agua.` };
  if (shot.at) {
    return { news: shot.result === "SUNK" ? `${shot.by} hundió ${sunk(shot)} de ${shot.at}.` : `${shot.by} dio en ${shot.cell}.` };
  }
  return { news: shot.result === "SUNK" ? `${shot.by} hundió tu ${sinkName(shot)}.` : `${shot.by} te dio en ${shot.cell}.` };
}

/** "Agua", "Impacto" or "Hundido: Crucero 2". */
export function shotResult(shot: Pick<SeenShot, "result" | "ship">) {
  if (shot.result === "SUNK") return shot.ship ? `Hundido: ${shipName(shot.ship)}` : "Hundido";
  return shot.result === "HIT" ? "Impacto" : "Agua";
}

export function countShots(count: number) {
  if (!count) return "Sin tiros";
  return `${count} ${count === 1 ? "tiro" : "tiros"}`;
}

const sunk = (shot: SeenShot) => (shot.ship ? shipWithArticle(shot.ship) : "un barco");
const sinkName = (shot: SeenShot) => (shot.ship ? shipName(shot.ship) : "barco");
/** "La CPU" goes in the middle of a sentence as "la CPU"; people keep their name as they wrote it. */
const lowerArticle = (name: string) => (name === "La CPU" ? "la CPU" : name);
