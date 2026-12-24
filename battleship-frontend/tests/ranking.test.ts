import { test } from "node:test";
import { strict as assert } from "node:assert";
import { leaders, outsideNote } from "../app/lib/ranking";
import type { RankingEntry } from "../app/lib/types";

const places = (count: number): RankingEntry[] => Array.from({ length: count }, (_, index) => ({
  rank: index + 1, jugadorId: index + 1, nombre: `cuenta ${index + 1}`, puntos: 1400 - index, gamesPlayed: 3, wins: 2, losses: 1,
}));
const reader = (usuarioId: number | null) => ({ guest: usuarioId === null, usuarioId, rating: 1180, gamesPlayed: 1 });
const ranks = (rows: RankingEntry[]) => rows.map((row) => row.rank);

test("the short ranking ends with the place of whoever is looking", () => {
  assert.deepEqual(ranks(leaders(places(12), reader(9), 5)), [1, 2, 3, 4, 5, 9]);
  assert.deepEqual(ranks(leaders(places(12), reader(3), 5)), [1, 2, 3, 4, 5]);
  assert.deepEqual(ranks(leaders(places(12), reader(null), 5)), [1, 2, 3, 4, 5]);
  assert.deepEqual(ranks(leaders(places(2), null, 5)), [1, 2]);
});

test("whoever comes after the last place is told so", () => {
  assert.equal(outsideNote(places(50), reader(80)), "Aquí salen los 50 primeros. Tu rating es 1180.");
  assert.equal(outsideNote(places(50), reader(50)), null);
  assert.equal(outsideNote(places(49), reader(80)), null);
  assert.equal(outsideNote(places(50), { ...reader(80), gamesPlayed: 0 }), null);
  assert.equal(outsideNote(places(50), reader(null)), null);
  assert.equal(outsideNote(places(50), null), null);
});
