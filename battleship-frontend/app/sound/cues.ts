import type { PlayOptions } from "../components/ui/sound/engine";
import type { SeenShot } from "../lib/battle";
import { parseCell } from "../lib/fleet";
import { placementReducer, type PlacementAction, type PlacementState } from "../lib/placement";
import type { PracticeMatch } from "../lib/practice";
import { isMyTurn, isOver, isPlaying, readMatch, rematchVotes, rivalSeat } from "../lib/table";
import { BOARD_SIZE, type CellShot, type TableSnapshot } from "../lib/types";
import type { KIT } from "./kit";

export type Effect = keyof typeof KIT.takes;

export interface Cue extends PlayOptions {
  name: Effect;
}

/* ---------- Placing the fleet ---------- */

/** A longer ship is heavier, so it sounds lower. */
const RATES = [1.15, 1.05, 0.95, 0.86];
const rateOf = (size: number) => RATES[size - 1] ?? 1;

const several = (name: Effect, sizes: number[]): Cue[] => sizes.map((size, index) => ({ name, rate: rateOf(size), delay: index * 0.07 }));

/** What a step of placing the fleet sounds like. */
export function placementCues(state: PlacementState, action: PlacementAction): Cue[] {
  // Each time that the fleet goes at random it is another one, so this does not look at how it ended up.
  if (action.type === "random") return several("place", [4, 3, 2, 1]);
  if (action.type === "clear") return several("lift", [2, 3, 4]);
  const next = placementReducer(state, action);
  if (next === state) return [];
  const { held, fleet } = state;
  switch (action.type) {
    case "rotate":
      return [{ name: "rotate" }];
    case "choose":
      return [{ name: "lift", rate: rateOf(next.held!.ship.size) }];
    case "release":
      return [{ name: "place", rate: rateOf(held!.ship.size) }];
    case "press": {
      const pan = panOf(action.cell);
      if (next.fleet.length > fleet.length) return [{ name: "place", rate: rateOf(held!.ship.size), pan }];
      if (next.held?.origin && next.held.origin !== held?.origin) return [{ name: "lift", rate: rateOf(next.held.ship.size), pan }];
      return [{ name: "refuse", pan }];
    }
  }
  return [];
}

/* ---------- Shots ---------- */

/** From the cannon to the water, in seconds. */
const FLIGHT = 0.28;
/** The answer to an own shot at a table already took a moment to come. */
const ANSWERED = 0.1;
/** Shots that come at once are heard one after the other, and no more than these. */
const TOGETHER = 3;
const APART = 0.35;
/** The result waits for the last ship to go down. */
const AFTER_SINKING = 1.5;
const AT_ONCE = 0.3;

const LANDING: Record<CellShot, Effect> = { MISS: "water", HIT: "hit", SUNK: "sunk" };
/** In the own fleet everything is nearer and heavier, except the water, which is good news. */
const RECEIVED: Record<CellShot, PlayOptions> = { MISS: { rate: 0.92, gain: 0.55 }, HIT: { rate: 0.88 }, SUNK: { rate: 0.88 } };
const ENDINGS = { win: { name: "win", duck: 3.2 }, loss: { name: "loss", duck: 3.2 } } as const satisfies Record<string, Cue>;

/** The own cannon. At a table it sounds when the shot is sent, and where it fell when the answer comes. */
export const FIRE: Cue = { name: "fire", pan: 0.12 };

/** A little towards where the cell is. During a match the sea of the rival is at the left and the own fleet at the right. */
export function panOf(cell: string, sea?: "rival" | "own") {
  const col = parseCell(cell)?.col ?? 0;
  return (sea === "own" ? 0.22 : sea ? -0.22 : 0) + (col / (BOARD_SIZE - 1) - 0.5) * 0.3;
}

/**
 * The cannon of the rival is far and falls near. The own one, the other way around. `sent` is an own shot whose cannon
 * was already heard, and `own` the name of who has the sea at the right, for whoever only watches.
 */
function shotCues({ by, at, cell, result }: Pick<SeenShot, "by" | "at" | "cell" | "result">, { delay = 0, own = "", sent = false } = {}): Cue[] {
  const lands = { name: LANDING[result], delay: delay + (sent ? ANSWERED : FLIGHT), ...(result === "SUNK" && { duck: 1.2 }) };
  if (by === null) return [...(sent ? [] : [{ ...FIRE, delay }]), { ...lands, pan: panOf(cell, "rival") }];
  if (at === null) return [{ name: "fire", far: true, gain: 0.6, pan: -0.2, delay }, { ...lands, ...RECEIVED[result], pan: panOf(cell, "own") }];
  return [{ name: "fire", far: true, gain: 0.4, delay }, { ...lands, gain: 0.5, pan: panOf(cell, at === own ? "own" : "rival") }];
}

/** What changed in a match against the computer. `atOnce` is when it does not wait between its shots. */
export function practiceCues(before: PracticeMatch, after: PracticeMatch, atOnce = false): Cue[] {
  const cues: Cue[] = [];
  const shot = after.history.length > before.history.length ? after.history[after.history.length - 1] : null;
  let delay = 0;
  if (shot) {
    const byCpu = shot.by === "cpu";
    if (atOnce && byCpu) delay = APART * (after.history.length - 1 - after.history.findLastIndex((other) => other.by === "player"));
    cues.push(...shotCues({ ...shot, by: byCpu ? "cpu" : null, at: byCpu ? null : "cpu" }, { delay }));
  }
  if (after.winner && !before.winner) {
    cues.push({ ...ENDINGS[after.winner === "player" ? "win" : "loss"], delay: delay + (shot ? AFTER_SINKING : AT_ONCE) });
  }
  return cues;
}

/* ---------- At a table ---------- */

/** What changed at a table between two answers of the server. What somebody waits for is also heard from another tab. */
export function tableCues(before: TableSnapshot, after: TableSnapshot): Cue[] {
  const cues: Cue[] = [];
  const sameMatch = after.partidaId !== null && before.partidaId === after.partidaId;
  const over = sameMatch && isPlaying(before) && isOver(after);
  const starts = isPlaying(after) && !(sameMatch && isPlaying(before));

  // Both are ready: there is a minute to place the fleet.
  if (starts) cues.push({ name: "on", alert: true });
  if (sameMatch) cues.push(...matchCues(before, after, over));

  if (after.mySeat && after.mySeat === before.mySeat) {
    const was = rivalSeat(before);
    const rival = rivalSeat(after);
    if (rival && rival.jugadorId !== was?.jugadorId) cues.push({ name: "arrival", alert: true });
    else if (was && !rival && !over) cues.push({ name: "close", alert: true });
    else if (rival?.ready && !was?.ready && !isPlaying(after)) cues.push({ name: "on", alert: true });
    if (rematchVotes(after).theirs && !rematchVotes(before).theirs) cues.push({ name: "arrival", alert: true });
  } else if (before.mySeat && !after.mySeat) {
    // Whoever leaves sees nothing else of the table, so this one was taken away.
    cues.push({ name: "refuse", alert: true });
  }
  return cues;
}

function matchCues(before: TableSnapshot, after: TableSnapshot, over: boolean): Cue[] {
  const cues: Cue[] = [];
  const { watching, own, shots } = readMatch(after);
  const fresh = shots.slice(readMatch(before).shots.length).slice(-TOGETHER);
  fresh.forEach((shot, index) => {
    cues.push(...shotCues(shot, { delay: index * APART, own: own.name, sent: shot.by === null && !shot.automatic }));
  });
  const last = Math.max(0, fresh.length - 1) * APART;

  const battle = after.estado === "IN_PROGRESS" && before.estado !== "IN_PROGRESS";
  if (battle) cues.push({ name: "horn", duck: 2, alert: true, ...(watching && { gain: 0.6 }) });
  else if (isPlaying(after) && placed(after) > placed(before)) cues.push({ name: "on", alert: true });

  if (over) {
    const delay = last + (fresh.length ? AFTER_SINKING : AT_ONCE);
    if (watching) cues.push({ ...ENDINGS.win, delay, gain: 0.5, alert: true });
    else cues.push({ ...ENDINGS[after.ganadorId === own.id ? "win" : "loss"], delay, alert: true });
  } else if (isMyTurn(after) && (!isMyTurn(before) || fresh.some((shot) => shot.by !== null))) {
    // After the horn, or after seeing where the shot of the rival fell. One answer may bring both turns.
    cues.push({ name: "turn", delay: battle ? 1.6 : last + (fresh.length ? FLIGHT + 0.5 : AT_ONCE), alert: true });
  }
  return cues;
}

/** How many of the two fleets are in their place. */
function placed({ privateView }: TableSnapshot) {
  return Number(privateView?.ownShipsPlaced ?? false) + Number(privateView?.opponentShipsPlaced ?? false);
}
