// Git tree key map and the moves behind the new keys: `node --test tests/`.
// Fixture tests/fixtures/git-log-remotes.txt, newest first (see gitmap.test.mjs):
//  0 Usage by model [claude/usage-panel]   7 Merge feature/login <v1.0>  (parents 8, 9)
//  1 Hotfix @main <v1.1>                   8 Docs: install
//  2 Merge fix/header (parents 3, 4)       9 Login validation [feature/login] {origin/feature/login}
//  3 Bump deps {origin/main}              10 Login form
//  4 Fix header [fix/header]              11 Config loader
//  5 Usage sparkline                      12 Add readme <v0.1>
//  6 Usage panel                          13 Initial commit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as G from "../ascii/mods/ascii/gitdata.js";
import * as K from "../ascii/mods/ascii/gitkeys.js";

const F = fileURLToPath(new URL("./fixtures/", import.meta.url));
const commits = G.parseGraph(readFileSync(F + "git-log-remotes.txt", "utf8"), ["origin"]).filter((r) => r.commit).map((r) => r.commit);

// A key event as Herdr hands it to on_key_down.
const ev = (key, key_char = key.length === 1 ? key : undefined, modifiers = {}) => ({ key, key_char, modifiers });

test("keys the person already uses keep their action", () => {
  const keep = {
    o: "overview", z: "zoom", g: "latest", h: "head", n: "tipNext", N: "tipPrev",
    u: "pushNext", U: "pushPrev", pageup: "pageUp", pagedown: "pageDown",
    "]": "tipNext", "[": "tipPrev", "}": "pushNext", "{": "pushPrev", m: "more", enter: "open",
    escape: "close", r: "refresh", a: "allBranches", p: "parents", G: "oldest", home: "latest", end: "oldest",
    j: "down", k: "up", down: "down", up: "up", left: "mapOlder", right: "mapNewer",
  };
  for (const [key, action] of Object.entries(keep)) assert.equal(K.resolve(K.token(ev(key))), action, key);
  // Shifted letters arrive as key "n" + key_char "N".
  assert.equal(K.resolve(K.token(ev("n", "N", { shift: true }))), "tipPrev");
});

test("no key does two things in the tree", () => {
  assert.deepEqual(K.duplicates(K.TREE_KEYS), []);
});

test("? help lists every action with its keys, grouped, as drawn", () => {
  const help = K.helpSections(K.TREE_KEYS);
  assert.deepEqual(help.map((s) => s.title), ["move", "map", "show", "panel"]);
  const move = help[0].lines;
  assert.deepEqual(move[0], { keys: "k ↑", label: "newer commit" });
  assert.deepEqual(help.flatMap((s) => s.lines).find((l) => l.label === "list merge commits"), { keys: "+", label: "list merge commits" });
  assert.deepEqual(help[3].lines.at(-1), { keys: "Esc", label: "close the panel" });
  assert.equal(help.flatMap((s) => s.lines).length, K.TREE_KEYS.length);
});

test("< goes to the first parent, > to the nearest child; stays put at the ends", () => {
  assert.equal(K.parentIndex(commits, 2), 3);   // merge fix/header -> first parent Bump deps
  assert.equal(K.parentIndex(commits, 4), 7);   // Fix header -> the feature/login merge
  assert.equal(K.parentIndex(commits, 13), 13); // root: nowhere to go
  assert.equal(K.childIndex(commits, 3), 2);    // Bump deps -> the merge on top of it
  assert.equal(K.childIndex(commits, 7), 6);    // three children (3, 4, 6): the nearest
  assert.equal(K.childIndex(commits, 0), 0);    // newest: nowhere to go
});

test("b / t / + list branches, tags and merges, each entry pointing at its commit", () => {
  assert.deepEqual(K.entries(commits, "branches").map((e) => [e.label, e.i]),
    [["claude/usage-panel", 0], ["main", 1], ["fix/header", 4], ["feature/login", 9], ["origin/main", 3], ["origin/feature/login", 9]]);
  assert.deepEqual(K.entries(commits, "tags").map((e) => [e.label, e.i]), [["v1.1", 1], ["v1.0", 7], ["v0.1", 12]]);
  assert.deepEqual(K.entries(commits, "merges").map((e) => [e.label, e.i]),
    [["18e1b49 Merge branch 'fix/header'", 2], ["d0b9667 Merge branch 'feature/login'", 7]]);
});

test("/ search: hash prefix, words in the message, author; case ignored; empty finds nothing", () => {
  assert.deepEqual(K.search(commits, "login").map((e) => e.i), [7, 9, 10]);
  assert.deepEqual(K.search(commits, "LOGIN FORM").map((e) => e.i), [10]);
  assert.deepEqual(K.search(commits, "18e1").map((e) => e.i), [2]);
  assert.equal(K.search(commits, "ada").length, 14);
  assert.deepEqual(K.search(commits, "  "), []);
  assert.equal(K.search(commits, "login")[0].label, "d0b9667 Merge branch 'feature/login'");
});

test("a box: typing filters, arrows choose, enter jumps, escape closes only the box", () => {
  let r = { box: K.openBox("tags") };
  assert.deepEqual(K.boxItems(r.box, commits).map((e) => e.label), ["v1.1", "v1.0", "v0.1"]);
  r = K.boxKey(r.box, "down", commits);                   // v1.0
  assert.equal(r.box.sel, 1);
  r = K.boxKey(r.box, "enter", commits);
  assert.deepEqual(r, { box: null, go: 7 });

  r = { box: K.openBox("branches") };
  for (const ch of "feat") r = K.boxKey(r.box, ch, commits);
  assert.deepEqual(K.boxItems(r.box, commits).map((e) => e.label), ["feature/login", "origin/feature/login"]);
  r = K.boxKey(r.box, "backspace", commits);
  assert.equal(r.box.query, "fea");
  assert.deepEqual(K.boxKey(r.box, "escape", commits), { box: null });

  r = { box: K.openBox("search") };
  for (const ch of "login") r = K.boxKey(r.box, ch, commits);
  r = K.boxKey(r.box, "up", commits);                     // stays on the first
  assert.deepEqual(K.boxKey(r.box, "enter", commits), { box: null, go: 7 });
  // Letters are text here, not tree keys: "n" doesn't jump to a branch tip.
  assert.equal(K.boxKey(K.openBox("search"), "n", commits).box.query, "n");
});

test("the help box closes with ? or escape and swallows other keys", () => {
  const help = K.openBox("help");
  assert.deepEqual(K.boxKey(help, "?", commits), { box: null });
  assert.deepEqual(K.boxKey(help, "escape", commits), { box: null });
  assert.deepEqual(K.boxKey(help, "n", commits), { box: help });
});

test("space types a space in the search box", () => {
  let r = { box: K.openBox("search") };
  for (const t of ["l", "o", "g", "i", "n", "space", "f"]) r = K.boxKey(r.box, t, commits);
  assert.equal(r.box.query, "login f");
  assert.deepEqual(K.boxItems(r.box, commits).map((e) => e.i), [7, 10]); // "feature/login" has an f too
});
