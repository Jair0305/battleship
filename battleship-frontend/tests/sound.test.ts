import { test } from "node:test";
import { strict as assert } from "node:assert";
import { existsSync, statSync } from "node:fs";
import type { SoundKit } from "../app/components/ui/sound/engine";
import { placementReducer, startPlacement, type PlacementAction, type PlacementState } from "../app/lib/placement";
import { cpuShot, playerShot, resignPractice, startPractice, type PracticeMatch } from "../app/lib/practice";
import { FLEET, type CellShot, type TableSnapshot } from "../app/lib/types";
import { panOf, placementCues, practiceCues, tableCues, type Cue } from "../app/sound/cues";
import { KIT } from "../app/sound/kit";
import { practiceScene, tableScene } from "../app/sound/scenes";
import { ALBA, BRUNO, playing, seat, shot, table, watched } from "./tables";

/** Ships on every other row, in two groups: the battleship from A1 to A4 and a boat alone in I7. */
const fleet = FLEET.map((ship, index) => ({
  ...ship,
  orientation: "H" as const,
  cells: Array.from({ length: ship.size }, (_, col) => `${"ACEGI"[index % 5]}${col + (index < 5 ? 1 : 7)}`),
}));

const names = (cues: Cue[]) => cues.map((cue) => cue.name);
const delays = (cues: Cue[]) => cues.map((cue) => Number((cue.delay ?? 0).toFixed(2)));
/** What a person hears who is looking at another tab. */
const called = (cues: Cue[]) => names(cues.filter((cue) => cue.alert));

/* ---------- Placing the fleet ---------- */

/** What the last of these steps sounds like. */
function step(...actions: PlacementAction[]) {
  const last = actions.pop()!;
  const state = actions.reduce<PlacementState>(placementReducer, startPlacement(FLEET));
  return placementCues(state, last);
}
const press = (cell: string): PlacementAction => ({ type: "press", cell });

test("a ship sounds lower the longer it is, when it is placed, lifted, chosen and put back", () => {
  assert.deepEqual(step(press("A1")), [{ name: "place", rate: 0.86, pan: -0.15 }]);
  assert.deepEqual(step(press("A1"), press("C1")), [{ name: "place", rate: 0.95, pan: -0.15 }]);
  assert.deepEqual(step(press("A1"), press("A4")), [{ name: "lift", rate: 0.86, pan: panOf("A4") }]);
  assert.deepEqual(step({ type: "choose", key: "boat_1" }), [{ name: "lift", rate: 1.15 }]);
  assert.deepEqual(step(press("A1"), press("A2"), { type: "release" }), [{ name: "place", rate: 0.86 }]);
});

test("a spot where the ship does not fit says so, and one where nothing happens says nothing", () => {
  assert.deepEqual(names(step(press("A1"), press("B2"))), ["refuse"]);
  assert.deepEqual(step({ type: "point", cell: "D4" }), []);
  assert.deepEqual(step({ type: "release" }), []);
  // The one that is already in hand.
  assert.deepEqual(step({ type: "choose", key: "battleship_1" }), []);
  const full = startPlacement(FLEET, fleet);
  assert.deepEqual(placementCues(full, press("J10")), []);
  assert.deepEqual(placementCues(full, { type: "rotate" }), []);
});

test("lifting another ship while one is in hand is heard as lifting", () => {
  assert.deepEqual(names(step(press("A1"), press("C1"), press("A1"), press("C1"))), ["lift"]);
});

test("a whole fleet falls in place one ship after the other", () => {
  assert.deepEqual(names(step({ type: "random" })), ["place", "place", "place", "place"]);
  assert.deepEqual(delays(step({ type: "random" })), [0, 0.07, 0.14, 0.21]);
  assert.deepEqual(names(step(press("A1"), { type: "clear" })), ["lift", "lift", "lift"]);
  assert.deepEqual(names(step({ type: "rotate" })), ["rotate"]);
});

/* ---------- Against the computer ---------- */

const start = () => startPractice("cadete", fleet, fleet);
const fire = (match: PracticeMatch, cell: string) => {
  const next = playerShot(match, cell);
  return { next, cues: practiceCues(match, next) };
};

test("an own shot is the cannon and then where it fell", () => {
  const { next, cues } = fire(start(), "A1");
  assert.deepEqual(names(cues), ["fire", "hit"]);
  assert.deepEqual(delays(cues), [0, 0.28]);
  assert.ok(cues.every((cue) => !cue.far));
  assert.ok(cues[1].pan! < 0);
  assert.deepEqual(names(fire(next, "B1").cues), ["fire", "water"]);
  assert.deepEqual(names(fire(["A2", "A3"].reduce(playerShot, next), "A4").cues), ["fire", "sunk"]);
});

test("the cannon of the computer is far and its shots fall near", () => {
  const waiting = playerShot(start(), "J10");
  const next = cpuShot(waiting, () => 0);
  assert.equal(next.history.at(-1)!.cell, "A1");
  const [cannon, landing] = practiceCues(waiting, next);
  assert.deepEqual([cannon.name, cannon.far, landing.name, landing.far], ["fire", true, "hit", undefined]);
  assert.ok(landing.pan! > 0);
  // A hit on the own fleet is heavier than one on theirs.
  assert.ok(landing.rate! < 1);
});

test("without motion the computer shoots at once, and its shots are still heard one by one", () => {
  let match = playerShot(start(), "J10");
  const heard: number[] = [];
  for (let turn = 0; turn < 3; turn += 1) {
    const next = cpuShot(match, () => 0);
    heard.push(...delays(practiceCues(match, next, true)));
    match = next;
  }
  assert.deepEqual(heard, [0.35, 0.63, 0.7, 0.98, 1.05, 1.33]);
});

test("the result waits for the last ship to go down, and giving up does not wait", () => {
  let match = start();
  let cues: Cue[] = [];
  for (const cell of fleet.flatMap((ship) => ship.cells)) ({ next: match, cues } = fire(match, cell));
  assert.equal(match.winner, "player");
  assert.deepEqual(names(cues), ["fire", "sunk", "win"]);
  assert.deepEqual(delays(cues), [0, 0.28, 1.5]);
  assert.deepEqual(practiceCues(start(), resignPractice(start())), [{ name: "loss", duck: 3.2, delay: 0.3 }]);
  assert.deepEqual(practiceCues(match, match), []);
});

/* ---------- At a table ---------- */

const waiting = (changes: Partial<TableSnapshot> = {}) => table({ mySeat: "A", seatA: seat("A", ALBA), ...changes });
const facing = (mine = false, theirs = false, changes: Partial<TableSnapshot> = {}) =>
  waiting({ estado: "PLAYERS_SEATED", seatA: seat("A", ALBA, mine), seatB: seat("B", BRUNO, theirs), ...changes });
/** Both place their fleets. */
const placing = (own = false, theirs = false) => {
  const battle = playing([], { estado: "PLACING_SHIPS", seatA: seat("A", ALBA, true), seatB: seat("B", BRUNO, true) });
  return { ...battle, privateView: { ...battle.privateView!, ownShipsPlaced: own, opponentShipsPlaced: theirs } };
};

test("whoever waits for a rival hears them come, confirm and leave, also from another tab", () => {
  assert.deepEqual(called(tableCues(waiting(), facing())), ["arrival"]);
  assert.deepEqual(called(tableCues(facing(true), facing(true, true))), ["on"]);
  assert.deepEqual(called(tableCues(facing(), waiting())), ["close"]);
  assert.deepEqual(tableCues(facing(), facing(true)), []);
  assert.deepEqual(tableCues(facing(), facing()), []);
});

test("losing the seat without asking for it is told", () => {
  assert.deepEqual(called(tableCues(facing(), table({ seatB: seat("B", BRUNO) }))), ["refuse"]);
});

test("placing starts, each fleet that is ready is told and the horn opens the battle", () => {
  assert.deepEqual(called(tableCues(facing(true), placing())), ["on"]);
  assert.deepEqual(called(tableCues(placing(), placing(false, true))), ["on"]);
  assert.deepEqual(called(tableCues(placing(), placing(true))), ["on"]);
  const mine = tableCues(placing(true), playing());
  assert.deepEqual(called(mine), ["horn", "turn"]);
  // The turn is not told over the horn.
  assert.deepEqual(delays(mine), [0, 1.6]);
  assert.deepEqual(names(tableCues(placing(true), playing([], { turnoActualJugadorId: BRUNO }))), ["horn"]);
});

test("at a table the own cannon sounds when the shot is sent, so the answer only brings where it fell", () => {
  const hit = tableCues(playing(), playing([shot(ALBA, "C7", "HIT")]));
  assert.deepEqual(names(hit), ["hit"]);
  assert.deepEqual(delays(hit), [0.1]);
  const late = tableCues(playing(), playing([shot(ALBA, "C7", "MISS", true)], { turnoActualJugadorId: BRUNO }));
  assert.deepEqual(names(late), ["fire", "water"]);
});

test("the turn is told after seeing where the shot of the rival fell, and only when it changes", () => {
  const theirs = playing([], { turnoActualJugadorId: BRUNO });
  const back = tableCues(theirs, playing([shot(BRUNO, "D4")]));
  assert.deepEqual(names(back), ["fire", "water", "turn"]);
  assert.deepEqual(called(back), ["turn"]);
  assert.deepEqual(delays(back), [0, 0.28, 0.78]);
  assert.deepEqual(names(tableCues(theirs, { ...playing([shot(BRUNO, "D4", "HIT")]), turnoActualJugadorId: BRUNO })), ["fire", "hit"]);
});

test("a turn that went and came back in one answer is told too", () => {
  const cues = tableCues(playing(), playing([shot(ALBA, "C9"), shot(BRUNO, "D4")]));
  assert.deepEqual(names(cues), ["water", "fire", "water", "turn"]);
  assert.deepEqual(delays(cues), [0.1, 0.35, 0.63, 1.13]);
});

test("the shots that were missed are heard one after the other, and never more than three", () => {
  const all = ["A1", "B1", "C1", "D1", "E1"].map((cell) => shot(BRUNO, cell, "HIT"));
  const cues = tableCues(playing([], { turnoActualJugadorId: BRUNO }), playing(all, { turnoActualJugadorId: BRUNO }));
  assert.deepEqual(names(cues), ["fire", "hit", "fire", "hit", "fire", "hit"]);
  assert.deepEqual(delays(cues), [0, 0.28, 0.35, 0.63, 0.7, 0.98]);
});

test("each side hears its own result, once", () => {
  const over = (winner: number, changes: Partial<TableSnapshot> = {}) =>
    playing([shot(winner, "C7", "WIN")], { estado: "FINISHED", ganadorId: winner, turnoActualJugadorId: null, ...changes });
  assert.deepEqual(names(tableCues(playing(), over(ALBA))), ["sunk", "win"]);
  assert.deepEqual(names(tableCues(playing(), over(BRUNO))), ["fire", "sunk", "loss"]);
  assert.deepEqual(delays(tableCues(playing(), over(BRUNO))), [0, 0.28, 1.5]);
  assert.deepEqual(tableCues(over(ALBA), over(ALBA)), []);
  // When the rival leaves the match, the result says enough.
  const gone = over(ALBA, { estado: "ABANDONED", seatB: seat("B", null) });
  const left = tableCues(playing(), { ...gone, privateView: playing().privateView });
  assert.deepEqual(called(left), ["win"]);
  assert.deepEqual(delays(left), [0.3]);
});

test("the rematch is asked for, accepted or refused", () => {
  const over = playing([], { estado: "FINISHED", ganadorId: ALBA });
  assert.deepEqual(called(tableCues(over, { ...over, rematchB: true })), ["arrival"]);
  assert.deepEqual(tableCues(over, { ...over, rematchA: true }), []);
  assert.deepEqual(called(tableCues(over, { ...over, seatB: seat("B", null) })), ["close"]);
  assert.deepEqual(called(tableCues({ ...over, rematchA: true }, { ...placing(), partidaId: 41 })), ["on"]);
});

test("whoever only watches hears both sides from outside, and no alarm of theirs", () => {
  const cues = tableCues(watched(), watched([shot(ALBA, "C2", "HIT"), shot(ALBA, "C9")]));
  assert.deepEqual(names(cues), ["fire", "hit", "fire", "water"]);
  assert.ok(cues.every((cue) => cue.gain! <= 0.5));
  assert.deepEqual(called(cues), []);
  const end = tableCues(watched(), watched([shot(ALBA, "C2", "WIN")], { estado: "FINISHED", ganadorId: ALBA }));
  assert.deepEqual(end.at(-1), { name: "win", duck: 3.2, delay: 1.5, gain: 0.5, alert: true });
});

/* ---------- Music ---------- */

test("the music follows the stage of the match", () => {
  assert.equal(tableScene(waiting()), null);
  assert.equal(tableScene(facing(true, true)), null);
  assert.deepEqual(tableScene(placing())?.layers, { base: 1, turn: 0, danger: 0 });
  assert.deepEqual(tableScene(playing())?.layers, { base: 1, turn: 1, danger: 0 });
  assert.deepEqual(tableScene(playing([], { turnoActualJugadorId: BRUNO }))?.layers, { base: 1, turn: 0, danger: 0 });
  const over = tableScene(playing([], { estado: "FINISHED", ganadorId: ALBA }))!;
  assert.deepEqual(over.layers, { base: 1 });
  assert.ok(over.level < tableScene(playing())!.level);
});

test("with three ships afloat on one side the end is near", () => {
  const sunk = (count: number) => fleet.slice(0, count).flatMap((ship) => ship.cells)
    .reduce<Record<string, CellShot>>((shots, cell) => ({ ...shots, [cell]: "SUNK" }), {});
  assert.equal(practiceScene({ ...start(), received: sunk(6) }).layers.danger, 0);
  assert.equal(practiceScene({ ...start(), received: sunk(7) }).layers.danger, 1);
  assert.equal(practiceScene({ ...start(), sent: sunk(7) }).layers.danger, 1);
  assert.equal(practiceScene({ ...start(), winner: "cpu" }).layers.danger, undefined);
});

/* ---------- Files ---------- */

const kit: SoundKit = KIT;

test("the files are all there, and small enough for a phone", () => {
  const { effects, themes } = kit;
  for (const { webm, mp3 } of [effects, ...Object.values(themes).map((theme) => theme.files)]) {
    const file = (name: string) => new URL(`../public/sound/${name}`, import.meta.url);
    assert.ok(existsSync(file(webm)) && existsSync(file(mp3)));
    assert.ok(statSync(file(webm)).size < 1_300_000);
  }
});

test("there is air between two effects, and every layer repeats in step with the longest one", () => {
  const takes = Object.values(kit.takes).flat().sort((left, right) => left[0] - right[0]);
  takes.forEach(([begin, length], index) => {
    assert.ok(begin > kit.mark + 0.1);
    if (index + 1 < takes.length) assert.ok(takes[index + 1][0] - begin - length > 0.03);
  });
  for (const { layers } of Object.values(kit.themes)) {
    const longest = Math.max(...Object.values(layers).map(([, length]) => length));
    for (const [, length] of Object.values(layers)) assert.ok(Math.abs((longest / length) % 1) < 1e-6);
  }
});
