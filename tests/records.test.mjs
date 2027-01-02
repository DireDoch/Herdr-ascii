// node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyStore, parseStore, serializeStore, addScore, isBetter, recentAverage, mergeStores, HISTORY } from "../ascii/mods/ascii/games/records.js";

test("first play sets the record without celebrating", () => {
  const r = addScore(emptyStore(), "reaction", 250, 1);
  assert.equal(r.store.games.reaction.best, 250);
  assert.equal(r.record, false);
  assert.equal(r.previous, null);
});

test("reaction: lower is better", () => {
  let s = addScore(emptyStore(), "reaction", 250, 1).store;
  const slower = addScore(s, "reaction", 300, 2);
  assert.equal(slower.record, false);
  assert.equal(slower.store.games.reaction.best, 250);
  const faster = addScore(slower.store, "reaction", 199, 3);
  assert.equal(faster.record, true);
  assert.equal(faster.previous, 250);
  assert.equal(faster.store.games.reaction.best, 199);
  assert.equal(faster.store.games.reaction.plays, 3);
});

test("sequence: higher is better, a tie is not a record", () => {
  let s = addScore(emptyStore(), "sequence", 7, 1).store;
  assert.equal(addScore(s, "sequence", 7, 2).record, false);
  assert.equal(addScore(s, "sequence", 8, 2).record, true);
  assert.equal(isBetter("sequence", 3, 4), false);
});

test("addScore leaves the old store untouched", () => {
  const s = addScore(emptyStore(), "sequence", 3, 1).store;
  addScore(s, "sequence", 9, 2);
  assert.equal(s.games.sequence.best, 3);
  assert.equal(s.games.sequence.history.length, 1);
});

test("history is capped, newest kept", () => {
  let s = emptyStore();
  for (let i = 0; i < HISTORY + 10; i++) s = addScore(s, "reaction", 300 + i, i).store;
  const h = s.games.reaction.history;
  assert.equal(h.length, HISTORY);
  assert.equal(h.at(-1).at, HISTORY + 9);
  assert.equal(s.games.reaction.plays, HISTORY + 10);
});

test("parseStore survives junk and round-trips", () => {
  assert.deepEqual(parseStore(null), emptyStore());
  assert.deepEqual(parseStore("{not json"), emptyStore());
  assert.deepEqual(parseStore('{"games":{"x":5,"y":{"history":[{"at":1},{"at":2,"score":4}]}}}').games,
    { y: { best: null, plays: 1, history: [{ at: 2, score: 4 }] } });
  const s = addScore(addScore(emptyStore(), "sequence", 4, 1).store, "reaction", 222, 2).store;
  assert.deepEqual(parseStore(serializeStore(s)), s);
});

test("recentAverage", () => {
  let s = emptyStore();
  assert.equal(recentAverage(s, "reaction"), null);
  for (const [i, v] of [900, 200, 300, 400, 500, 600].entries()) s = addScore(s, "reaction", v, i).store;
  assert.equal(recentAverage(s, "reaction"), 400);
});

test("mergeStores keeps the better best and both histories", () => {
  const a = addScore(addScore(emptyStore(), "reaction", 300, 1).store, "sequence", 5, 2).store;
  const b = addScore(emptyStore(), "reaction", 210, 3).store;
  const m = mergeStores(a, b);
  assert.equal(m.games.reaction.best, 210);
  assert.deepEqual(m.games.reaction.history.map((h) => h.at), [1, 3]);
  assert.equal(m.games.sequence.best, 5);
  assert.deepEqual(mergeStores(a, a), a);
});
