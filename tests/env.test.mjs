// The Git environment's pure parts: where frames go, keys, what the lists hold, colours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { place, PAD } from "../ascii/mods/ascii/base/layout.js";
import * as K from "../ascii/mods/ascii/base/keys.js";
import * as W from "../ascii/mods/ascii/git/rows.js";
import { inks, actionOf, SCENERY, LEVELS, visibilityOf, nextVisibility, levelName, veilOf } from "../ascii/mods/ascii/base/inks.js";
import { apart, contrast, lab, mix, readTheme } from "../ascii/mods/ascii/base/themecolors.js";
import { createGraph } from "../ascii/mods/ascii/git/graph.js";
import * as R from "../ascii/mods/ascii/git/read.js";
import { repo } from "./git-repo.mjs";

// ---- scenery ----

test("v goes round the named levels of scenery, from any percentage the slider left", () => {
  const round = [100]; for (let i = 0; i < 4; i++) round.push(nextVisibility(round.at(-1)));
  assert.deepEqual(round, [100, 60, 30, 0, 100]);
  assert.deepEqual([95, 60, 45, 5].map(nextVisibility), [60, 30, 30, 0]);
  for (const where of ["list", "detail", "diff"]) for (const mode of ["tree", "changes"]) assert.deepEqual(["v", "V"].map((k) => K.resolve(k, where, mode)), ["scenery", "panels"]);
});

test("what was saved is understood: names of before, numbers, anything else is full", () => {
  assert.deepEqual(["full", "soft", "faint", "hidden", 45, 0, 140, -3, undefined, null, NaN, "?"].map(visibilityOf), [100, 60, 30, 0, 45, 0, 100, 0, 100, 100, 100, 100]);
  assert.deepEqual([100, 60, 45, 0].map(levelName), ["full", "soft", "45%", "hidden"]);
  assert.deepEqual([100, 60, 0].map((n) => veilOf("#101010", n)), ["#10101000", "#10101066", "#101010ff"]);
  assert.equal(LEVELS[0][1], 100);
});

// ---- layout ----

const SIZES = [[1900, 1000], [1580, 940], [1000, 640], [930, 600], [900, 420], [760, 400], [600, 800], [420, 300]];
const ASKED = [{}, { detail: true }, { detail: true, expanded: true }];

test("frames stay in the panel and never overlap, at every size", () => {
  for (const [width, height] of SIZES) for (const asked of ASKED) {
    const p = place({ width, height, ...asked }), what = `${width}x${height} ${JSON.stringify(asked)}`;
    const frames = ["head", "list", "clear", "detail", "keys"].filter((n) => p[n]).map((n) => [n, p[n]]);
    for (const [n, r] of frames) assert.ok(r.w > 0 && r.h > 0 && r.x >= PAD && r.y >= PAD && r.x + r.w <= width - PAD && r.y + r.h <= height - PAD, `${what}: ${n} out`);
    frames.forEach(([a, r], i) => frames.slice(i + 1).forEach(([b, q]) => assert.ok(r.x + r.w <= q.x || q.x + q.w <= r.x || r.y + r.h <= q.y || q.y + q.h <= r.y, `${what}: ${a} over ${b}`)));
    assert.ok(p.list, `${what}: the list always shows`);
    if (asked.detail) assert.ok(p.detail, `${what}: a detail asked for shows`);
  }
});

test("room gives way in order: the detail waits to be asked for, then the clear zone goes", () => {
  const has = (width, height, asked) => { const p = place({ width, height, ...asked }); return [Boolean(p.detail), Boolean(p.clear)]; };
  assert.deepEqual(has(1000, 640), [true, true]);
  assert.deepEqual(has(760, 400), [false, true]);
  assert.deepEqual(has(760, 400, { detail: true }), [true, false]);
  assert.deepEqual(has(600, 800), [false, false]);
  assert.deepEqual(has(1000, 640, { detail: true, expanded: true }), [true, false]);
  // The list doesn't move when the detail opens beside it.
  assert.deepEqual(place({ width: 1000, height: 640 }).list, place({ width: 1000, height: 640, detail: true, expanded: true }).list);
});

// ---- keys ----

test("a key does one thing in a given place, and never something else in another", () => {
  const all = new Map();
  for (const k of K.KEYS) for (const key of k.keys) { assert.ok(!all.has(key), `${key}: ${all.get(key)} and ${k.id}`); all.set(key, k.id); }
});

test("the design's keys (D17) do what it says", () => {
  const want = { j: "down", k: "up", "/": "search", b: "branches", t: "tags", s: "stashes", n: "tipNext", N: "tipPrev", g: "first", h: "head", r: "refresh", "?": "help", 1: "changes", 2: "tree", tab: "switch", enter: "open", escape: "back", y: "copy" };
  for (const [key, id] of Object.entries(want)) assert.equal(K.resolve(key, "list", "tree"), id, key);
  for (const key of ["o", "z", "left", "right"]) assert.equal(K.resolve(key, "list", "tree"), null, key);
  assert.equal(K.resolve("tab", "diff", "tree"), null);
  assert.equal(K.resolve("h", "list", "changes"), null, "the history's keys rest in Changes");
});

test("shifted keys are read; ctrl, alt and cmd are left to Herdr", () => {
  assert.equal(K.token({ key: "n", key_char: "N", modifiers: { shift: true } }), "N");
  assert.equal(K.token({ key: "tab" }), "tab");
  for (const m of ["control", "alt", "platform", "function"]) assert.equal(K.token({ key: "b", key_char: "b", modifiers: { [m]: true } }), null);
});

test("the help lists every key once; the bottom line starts with the ways out", () => {
  assert.deepEqual(K.helpSections().flatMap((s) => s.lines).map((l) => l.label).sort(), K.KEYS.map((k) => k.label).sort());
  assert.match(K.hints("list", "tree"), /^\? keys {3}Esc back {3}/);
});

const DATA = {
  commits: [
    { hash: "aaa1", parents: ["bbb2", "ccc3"], author: "Ada", subject: "Merge login" },
    { hash: "bbb2", parents: ["ccc3"], author: "Bob", subject: "Fix the login form" }, { hash: "ccc3", parents: [], author: "Ada", subject: "Start" }],
  refs: { branches: [{ name: "main", hash: "aaa1", current: true, upstream: "origin/main", ahead: 2, behind: 1 }, { name: "feature/login", hash: "bbb2" }], remotes: [{ name: "origin/main", hash: "ccc3" }], tags: [{ name: "v1", hash: "ccc3" }] },
  stashes: [{ name: "stash@{0}", hash: "ddd4", text: "WIP" }],
};
const type = (box, keys) => keys.reduce((r, k) => K.boxKey(r.box, k, DATA), { box });

test("boxes: typing filters, arrows choose, Enter goes to that commit, Escape closes", () => {
  assert.deepEqual(type(K.openBox("branches"), ["l", "o", "g", "enter"]), { box: null, go: "bbb2" });
  assert.deepEqual(type(K.openBox("branches"), ["down", "down", "down", "enter"]), { box: null, go: "ccc3" }, "stops at the last");
  assert.deepEqual(type(K.openBox("stashes"), ["enter"]), { box: null, go: "ddd4" });
  assert.equal(type(K.openBox("tags"), ["x", "enter"]).box.query, "x", "nothing to go to: stays open");
  assert.equal(type(K.openBox("tags"), ["x", "backspace"]).box.query, "");
  assert.deepEqual(type(K.openBox("tags"), ["escape"]), { box: null });
  assert.match(K.boxItems(K.openBox("branches"), DATA)[0].note, /HEAD.*origin\/main ↑2 ↓1/);
});

test("search: a hash's start, or every word in the message or author", () => {
  const found = (query) => K.boxItems({ ...K.openBox("search"), query }, DATA).map((e) => e.hash);
  assert.deepEqual(found("bbb"), ["bbb2"]);
  assert.deepEqual(found("LOGIN ada"), ["aaa1"]);
  assert.deepEqual(found("login fix"), ["bbb2"]);
  assert.deepEqual(found(" "), []);
});

// ---- rows ----

test("changes: conflicts first; a file staged then edited has two rows, each its own state", (t) => {
  const r = repo(t);
  r.write("a.txt", "1\n"); r.git("add", "."); r.git("commit", "-qm", "one");
  r.write("a.txt", "1\n2\n"); r.git("add", "."); r.write("a.txt", "1\n2\n3\n4\n"); r.write("new.txt", "x\n");
  const ask = (args, parse) => parse(r.run(args).stdout);
  const status = ask(R.statusArgs(), R.parseStatus), stats = { staged: ask(R.changesArgs({ staged: true }), R.parseNumstat), unstaged: ask(R.changesArgs({ staged: false }), R.parseNumstat) };
  const rows = W.changeRows({ ...status, conflicts: [{ path: "both.txt", code: "U" }] }, stats);
  assert.deepEqual(rows.map((x) => x.key), ["head:conflict", "conflict:both.txt", "head:staged", "staged:a.txt", "head:unstaged", "unstaged:a.txt", "head:untracked", "untracked:new.txt"]);
  assert.deepEqual([rows[3].add, rows[5].add], [1, 2]);
});

test("moving skips the titles; after a refresh the same file stays selected, else its neighbour", () => {
  const rows = [{ key: "h1", head: true }, { key: "a" }, { key: "h2", head: true }, { key: "b" }, { key: "c" }];
  assert.equal(W.step(rows, 1, 1), 3);
  assert.equal(W.step(rows, 3, -1), 1);
  assert.equal(W.step(rows, 1, -Infinity), 1);
  assert.equal(W.step(rows, 1, Infinity), 4);
  assert.equal(W.find(rows, "b", 1), 3);
  assert.equal(W.find(rows, "gone", 2), 3);
  assert.equal(W.find(rows, "gone", 9), 4);
  assert.equal(W.find([], "gone", 3), 0);
});

test("a commit's detail names the parent compared, and says when a shallow clone stops there", () => {
  const files = [{ path: "a", code: "M", add: 2, del: 1, binary: false }], merge = { ...DATA.commits[0], at: 0 };
  const texts = (c, data, parent) => W.commitRows(c, data, parent, 80).map((r) => r.text ?? r.path);
  assert.ok(texts(merge, { files }, 1).includes("● parent 2 ccc3  (compared)"));
  assert.ok(texts(merge, { files }, 1).includes("1 file  +2 -1  against parent 2"));
  assert.ok(texts({ ...DATA.commits[2], at: 0 }, null, 0).includes("root commit: no parent"));
  const cut = texts({ ...DATA.commits[2], at: 0, grafted: true }, null, 0);
  assert.ok(cut.some((x) => /^Shallow clone/.test(x)) && !cut.includes("root commit: no parent"));
});

test("diff lines longer than the frame go on below; no character is lost", () => {
  const long = "x".repeat(24) + "😀" + "y".repeat(30), diff = { lines: [{ kind: "add", old: null, new: 1, text: long }, { kind: "same", old: 1, new: 2, text: "" }] };
  for (const cols of [10, 25, 26, 200]) {
    const rows = W.diffRows(diff, cols);
    assert.equal(rows.filter((r) => r.line === 0).map((r) => r.text).join(""), long);
    assert.ok(rows.every((r) => r.text.length <= cols && !/[\uD800-\uDBFF]$/.test(r.text)));
    assert.deepEqual(rows.filter((r) => r.new).map((r) => r.new), [1, 2]);
    assert.equal(rows[W.rowOfLine(rows, 1)].line, 1);
    assert.equal(new Set(rows.map((r) => r.key)).size, rows.length);
  }
  for (const d of [{ binary: true, lines: [] }, { tooBig: true, lines: [] }, { lines: [] }, { error: "no" }]) assert.equal(W.diffRows(d, 40).length, 1);
});

test("text is wrapped at spaces, or cut when a word is too long", () => {
  assert.deepEqual(W.wrap("one two three\n\nabcdefghijkl", 8), ["one two", "three", "", "abcdefgh", "ijkl"]);
  assert.deepEqual([30, 3700, 90000, 86400 * 40, 86400 * 800].map((s) => W.age(0, s)), ["now", "1 h", "1 d", "1 mo", "2 y"]);
});

// ---- history in slices ----

test("history loaded in slices is the history loaded at once, older stashes included", (t) => {
  const r = repo(t);
  r.write("a", "0"); r.git("add", "."); r.git("commit", "-qm", "c0");
  for (let i = 1; i < 12; i++) { r.write("a", String(i)); r.git("commit", "-qam", `c${i}`); }
  for (const s of ["first", "second"]) { r.write("a", s); r.git("stash", "push", "-qm", s); }
  const stashes = R.parseStashes(r.run(R.stashArgs()).stdout), tips = stashes.map((s) => s.hash);
  const get = (o) => R.parseHistory(r.run(R.historyArgs({ tips, ...o })).stdout);
  const whole = get({ limit: 100 }), graph = createGraph(), sliced = [], rows = [];
  for (let slice; (slice = get({ limit: 5, skip: sliced.length })).length;) { sliced.push(...slice); rows.push(...graph.append(slice)); }
  assert.deepEqual(sliced, whole);
  assert.deepEqual(rows, createGraph().append(whole));
  for (const s of stashes) assert.ok(whole.some((c) => c.hash === s.hash), s.name);
});

// ---- colours ----

test("a button takes a bright colour of the theme when it has one to itself: cyan in Tokyo Night", () => {
  const { theme, palette } = readTheme(readFileSync(new URL("./fixtures/omarchy/tokyo-night.toml", import.meta.url), "utf8"));
  const colors = { ...Object.fromEntries(theme.ansi.map((c, i) => [`ansi${i}`, c])), background: theme.background, foreground: theme.foreground, ...theme.colors };
  const off = (c) => apart(lab(actionOf(c)), lab(palette.bright_cyan));
  assert.ok(off(colors) <= 8, actionOf(colors)); // a touch lighter, to be read over the moon
  const white = { ...colors, foreground: "#eeeeef" }; // a whiter text lights the scene more
  assert.ok(off(white) <= 18 && off(white) < apart(lab(actionOf(white)), lab(palette.cyan)), actionOf(white));
  // Taken already: another one, or one made for it.
  assert.ok(off({ ...colors, working: palette.bright_cyan }) >= 15);
});

// A frame, as it looks over that colour of the scene.
const over = (glass, behind) => mix(behind.slice(0, 7), glass.slice(0, 7), parseInt(glass.slice(7), 16) / 255);

test("every text on a frame can be read (4.5:1), selected or not, in every theme", () => {
  const dir = new URL("../ascii/themes/", import.meta.url), home = new URL("./fixtures/omarchy/", import.meta.url);
  const themes = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), "utf8"))]);
  for (const f of readdirSync(home, { recursive: true }).filter((x) => x.endsWith(".toml"))) { const r = readTheme(readFileSync(new URL(f, home), "utf8")); if (r) themes.push([f, r.theme]); }
  assert.ok(themes.length > 11, "Omarchy fixtures are there too");
  for (const [name, th] of themes) {
    const colors = { ...Object.fromEntries(th.ansi.map((c, i) => [`ansi${i}`, c])), background: th.background, foreground: th.foreground, ...th.colors };
    const { ground, frame, selected, glass, thick, hover, line, focus, lanes, ...texts } = inks(colors);
    const seen = [colors.foreground, colors.accent].flatMap((c) => [over(thick, c), over(glass, mix(frame, c.slice(0, 7), SCENERY))]);
    for (const [ink, color] of Object.entries(texts)) for (const bg of [frame, selected, ...seen]) assert.ok(contrast(color, bg) >= 4.5, `${name}: ${ink} ${color} on ${bg}`);
    for (const l of lanes) assert.ok(contrast(l, frame) >= 3, `${name}: lane ${l}`);
    // What can be pressed looks like nothing else there, over the scene or not.
    const { action, ...others } = texts;
    for (const [ink, color] of Object.entries(others)) assert.ok(apart(lab(action), lab(color)) >= 15, `${name}: a button ${action} looks like ${ink} ${color}`);
    for (const bg of ["background", "chrome", "popover", "surface"]) assert.ok(contrast(actionOf(colors), colors[bg].slice(0, 7)) >= 4.5, `${name}: a button on ${bg}`);
  }
});
