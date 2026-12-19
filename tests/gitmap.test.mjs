// Minimap, navigation and miner logic for the Git tree panel: `node --test tests/`.
// Fixture tests/fixtures/git-log-remotes.txt: 14 commits, newest first:
//  0 Usage by model [claude/usage-panel]   7 Merge feature/login <v1.0>
//  1 Hotfix @main <v1.1>                   8 Docs: install
//  2 Merge fix/header                      9 Login validation [feature/login] {origin/feature/login}
//  3 Bump deps {origin/main}              10 Login form
//  4 Fix header [fix/header]              11 Config loader
//  5 Usage sparkline                      12 Add readme <v0.1>
//  6 Usage panel                          13 Initial commit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as G from "../ascii/mods/ascii/gitdata.js";
import * as M from "../ascii/mods/ascii/gitmap.js";

const F = fileURLToPath(new URL("./fixtures/", import.meta.url));
const rows = G.parseGraph(readFileSync(F + "git-log-remotes.txt", "utf8"), ["origin"]);
const commits = rows.filter((r) => r.commit).map((r) => r.commit);

test("lanes: HEAD's first-parent line is lane 0, branches below, lanes reused when free", () => {
  const L = M.layoutLanes(commits);
  assert.deepEqual(L.lane, [1, 0, 0, 0, 2, 1, 1, 0, 0, 1, 1, 0, 0, 0]);
  assert.equal(L.lanes, 3);
  assert.deepEqual(L.labels, ["main", "claude/usage-panel, feature/login", "fix/header"]);
});

test("lanes: past maxLanes, extra branches share the last lane", () => {
  const L = M.layoutLanes(commits, { maxLanes: 2 });
  assert.equal(L.lanes, 2);
  assert.equal(L.lane[4], 1); // fix/header squeezed in with the others
});

test("slots: fit buckets the whole history into the width, detail is 2 chars a commit", () => {
  const x = (s) => s.ranges;
  assert.deepEqual(x(M.slots({ n: 14, width: 7, zoom: "fit" })), [[0, 2], [2, 4], [4, 6], [6, 8], [8, 10], [10, 12], [12, 14]]);
  assert.deepEqual(x(M.slots({ n: 10, width: 7, zoom: "fit" })), [[0, 1], [1, 2], [2, 4], [4, 5], [5, 7], [7, 8], [8, 10]]);
  const roomy = M.slots({ n: 14, width: 40, zoom: "fit" });
  assert.equal(roomy.scale, 2);
  assert.equal(roomy.count, 14);
  const d = M.slots({ n: 14, width: 10, zoom: "detail", start: 99 });
  assert.deepEqual([d.scale, d.count, d.start], [2, 5, 9]);
  assert.deepEqual(d.ranges, [[9, 10], [10, 11], [11, 12], [12, 13], [13, 14]]);
  assert.equal(M.slotOf(M.slots({ n: 14, width: 7, zoom: "fit" }), 5), 2);
  assert.equal(M.slotOf(d, 3), -1);
  assert.equal(M.slotOf(d, 12), 3);
});

test("map grid: Mermaid-style lanes, oldest left, glyphs and connectors", () => {
  const L = M.layoutLanes(commits);
  const s = M.slots({ n: 14, width: 40, zoom: "fit" });
  const g = M.mapGrid(commits, L, s, { sel: 3, view: [2, 5] });
  assert.deepEqual(g.rows.map((r) => r.text), [
    "o-$-o-----o-$-------^-+-@   ",
    "    \\-o-^---X-o-o---------o ",
    "            \\-----o---/     ",
  ]);
  assert.equal(g.rows[0].roles[24], "head");
  assert.equal(g.rows[0].roles[2], "tag");
  assert.equal(g.rows[0].roles[20], "remote");
  assert.equal(g.rows[1].roles[6], "lane");
  // Ruler: = under what the list shows (commits 2..5), * at the selection.
  assert.equal(g.ruler, "----------------====*===----");
});

test("map grid: buckets show density, and unloaded history stays unexplored", () => {
  const L = M.layoutLanes(commits);
  // 28 commits in all, 14 loaded: the older half is unexplored on the left.
  const g = M.mapGrid(commits, L, M.slots({ n: 28, width: 14, zoom: "fit" }), { sel: 0, view: [0, 3], total: 28 });
  assert.equal(g.rows[0].text, ".......$oo$-^@");
  assert.equal(g.rows[0].roles[0], "unexplored");
  assert.equal(g.rows[1].text.slice(0, 7), "       ");
  // Two plain commits in one bucket read heavier than one (lane 1: 5 and 6).
  const fit = M.mapGrid(commits, L, M.slots({ n: 14, width: 4, zoom: "fit" }), { sel: 0, view: [0, 3] });
  assert.equal(fit.rows[1].text[2], "O");
});

test("viewport: list scroll offset -> the commits on screen", () => {
  const rc = M.rowCommits(rows);
  assert.deepEqual([...rc], [0, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7, 8, 8, 9, 10, 11, 11, 12, 13]);
  assert.deepEqual(M.visible({ offset: 40, height: 100, rowH: 20, rowCommit: rc }), [2, 5]);
  assert.deepEqual(M.visible({ offset: 0, height: 9999, rowH: 20, rowCommit: rc }), [0, 13]);
  assert.deepEqual(M.visible({ offset: 0, height: 0, rowH: 20, rowCommit: rc }), [0, 0]);
  assert.deepEqual(M.visible({ offset: 0, height: 100, rowH: 20, rowCommit: new Int32Array(0) }), [0, 0]);
});

test("detail map follows the selection; a click picks the commit under it", () => {
  // 40 slots wide map over 100 commits: selection near the left edge pulls the window.
  assert.equal(M.follow(50, 52, 40, 100, 4), 48);
  assert.equal(M.follow(50, 70, 40, 100, 4), 50);
  assert.equal(M.follow(50, 99, 40, 100, 4), 60);
  const L = M.layoutLanes(commits);
  const s = M.slots({ n: 14, width: 40, zoom: "fit" });
  // char 12 is slot 6 = x 6 = commit 7 (the v1.0 merge, lane 0)
  assert.equal(M.pick(s, L, { char: 12, lane: 0, total: 14 }), 7);
  // lane 1 at the same slot has no commit of its own: nearest commit in the slot
  assert.equal(M.pick(s, L, { char: 13, lane: 1, total: 14 }), 7);
  // A bucket: prefer the lane's newest commit in it.
  const b = M.slots({ n: 14, width: 4, zoom: "fit" });
  assert.equal(M.pick(b, L, { char: 2, lane: 1, total: 14 }), 5);
  assert.equal(M.pick(b, L, { char: 2, lane: 0, total: 14 }), 4); // no lane-0 commit there: the bucket's newest
  // Unexplored history: an index past the loaded ones (the panel loads more).
  const u = M.slots({ n: 28, width: 14, zoom: "fit" });
  assert.equal(M.pick(u, L, { char: 0, lane: 0, total: 28 }), 26);
  assert.equal(M.pick(u, L, { char: 99, lane: 0, total: 28 }), 1); // the newest slot: HEAD, lane 0
});

test("marks: branch tips and pushes, next/prev wraps around", () => {
  const m = M.marks(commits);
  assert.deepEqual(m.tips.map((t) => [t.i, t.name]), [[0, "claude/usage-panel"], [1, "main"], [4, "fix/header"], [9, "feature/login"]]);
  assert.deepEqual(m.pushes.map((t) => [t.i, t.name]), [[3, "origin/main"], [9, "origin/feature/login"]]);
  const at = m.tips.map((t) => t.i);
  assert.equal(M.step(at, 1, 1), 4);
  assert.equal(M.step(at, 5, 1), 9);
  assert.equal(M.step(at, 9, 1), 0);
  assert.equal(M.step(at, 0, -1), 9);
  assert.equal(M.step(at, 5, -1), 4);
  assert.equal(M.step([], 5, 1), 5);
  // Page moves by what's on screen less one row of overlap, clamped.
  assert.equal(M.page(10, 8, 1, 14), 13);
  assert.equal(M.page(10, 8, -1, 14), 3);
  assert.equal(M.page(0, 1, 1, 14), 1);
});

test("miner: digs down the depth bands as the selection goes back in history", () => {
  assert.deepEqual(M.shaft(5), ["surface", "dirt", "stone", "cavern", "underworld"]);
  assert.deepEqual(M.miner(0, 14, 10), { row: 0, stratum: "surface" });
  assert.deepEqual(M.miner(7, 14, 10), { row: 5, stratum: "stone" });
  assert.deepEqual(M.miner(13, 14, 10), { row: 9, stratum: "underworld" });
  assert.deepEqual(M.miner(5, 1, 10), { row: 0, stratum: "surface" });
  // The miner's band is the shaft's band at its row, at any height.
  for (const h of [3, 4, 7, 9]) for (let i = 0; i < 14; i++) { const m = M.miner(i, 14, h); assert.equal(M.shaft(h)[m.row], m.stratum); }
});

test("events: merge opens a door, tag a chest; only when the selection arrives", () => {
  assert.deepEqual(M.events(commits[2]), ["door"]);
  assert.deepEqual(M.events(commits[12]), ["chest"]);
  assert.deepEqual(M.events(commits[7]), ["door", "chest"]);
  assert.deepEqual(M.events(commits[5]), []);
  assert.deepEqual(M.arrivals(commits[2].hash, commits[2]), []);
  assert.deepEqual(M.arrivals(commits[3].hash, commits[2]), ["door"]);
  assert.deepEqual(M.arrivals(null, commits[7]), ["door", "chest"]);
});

test("sprites: same size every frame, 7-bit, still = the opened last frame, no frames when animations are off", () => {
  for (const kind of ["door", "chest", "miner"]) {
    const frames = M.SPRITES[kind];
    assert.ok(frames.length >= 2, kind);
    const w = frames[0][0].length;
    for (const f of frames) {
      assert.equal(f.length, frames[0].length, kind);
      for (const row of f) { assert.equal(row.length, w, kind); assert.match(row, /^[\x20-\x7e]*$/); }
    }
    const on = M.sprite(kind, true), off = M.sprite(kind, false);
    assert.deepEqual(on.map((r) => r.still), frames.at(-1));
    assert.ok(on.every((r, y) => r.frames.length === frames.length && r.frames[0] === frames[0][y]));
    assert.ok(off.every((r) => r.frames === null));
  }
});

test("lazy loading: how many commits to ask git for", () => {
  assert.equal(M.limitFor(400, 0, 300), 400); // all there
  assert.equal(M.limitFor(400, 399, 5000), 400); // loaded already
  assert.equal(M.limitFor(400, 400, 5000), 1400); // one past: next chunk
  assert.equal(M.limitFor(400, 3000, 5000), 3200); // jump far: that far plus a margin
  assert.equal(M.limitFor(400, 99999, 200000), M.MAX_COMMITS); // capped
});
