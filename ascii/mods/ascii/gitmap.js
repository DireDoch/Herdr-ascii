// The Git tree's minimap, navigation and miner, as pure functions (no herdr
// imports): tests/gitmap.test.mjs runs them under node, gitpanel.js draws them.
//
// Index space: `i` is a commit's position in the loaded list, 0 = newest (the
// vertical list's order). The minimap runs the other way, Mermaid-gitGraph
// style: x = n - 1 - i, oldest on the left, newest on the right, one row per
// lane (branch).

import { STRATA } from "./gitdata.js";

// ---- Lanes ---------------------------------------------------------------

// Branch rows for the minimap. HEAD's first-parent line is lane 0; then each
// branch tip (local branches, remote-tracking refs, tags, then anything left)
// walks its first parents until it meets a commit already placed. A chain goes
// in the lowest lane that is free over the indices it covers: from just after
// the commit that merged it to just before the commit it forked from.
// -> { lane: [lane per commit], lanes, labels: [names per lane], chains }
export function layoutLanes(commits, { maxLanes = 6 } = {}) {
  const n = commits.length;
  const at = new Map(commits.map((c, i) => [c.hash, i]));
  const lane = new Array(n).fill(-1);
  const mergedBy = new Map(); // commit index -> newest commit merging it in
  commits.forEach((c, i) => c.parents.slice(1).forEach((p) => { const j = at.get(p); if (j !== undefined && !mergedBy.has(j)) mergedBy.set(j, i); }));
  const busy = []; // per lane: [[lo, hi], ...]
  const chains = [];
  const name = (c) => (c.refs.head ? c.refs.branch ?? "HEAD" : c.refs.branches[0] ?? c.refs.remotes[0] ?? c.refs.tags[0] ?? "");
  const walk = (tip, forceLane) => {
    if (lane[tip] >= 0) return;
    const own = [];
    let i = tip;
    while (i !== undefined && lane[i] < 0) { own.push(i); i = at.get(commits[i].parents[0]); }
    const fork = i ?? -1;
    const lo = mergedBy.has(tip) ? mergedBy.get(tip) + 1 : tip;
    const hi = fork >= 0 ? fork - 1 : own[own.length - 1];
    let l = forceLane;
    if (l === undefined) {
      l = 1;
      while (l < maxLanes - 1 && (busy[l] ?? []).some(([a, b]) => a <= hi && lo <= b)) l++;
    }
    (busy[l] ??= []).push([lo, hi]);
    for (const k of own) lane[k] = l;
    chains.push({ name: name(commits[tip]), lane: l, tip, fork, merge: mergedBy.get(tip) ?? -1, lo, hi });
  };
  if (n) walk(Math.max(0, commits.findIndex((c) => c.refs.head)), 0);
  const order = [
    ...commits.map((c, i) => (c.refs.branches.length ? i : -1)),
    ...commits.map((c, i) => (c.refs.remotes.length ? i : -1)),
    ...commits.map((c, i) => (c.refs.tags.length ? i : -1)),
    ...commits.map((_, i) => i),
  ];
  for (const i of order) if (i >= 0) walk(i);
  const lanes = Math.max(0, ...lane) + (n ? 1 : 0);
  const labels = Array.from({ length: lanes }, (_, l) => [...new Set(chains.filter((c) => c.lane === l && c.name).map((c) => c.name))].join(", "));
  return { lane, lanes, labels, chains };
}

// ---- Slots: what one minimap cell covers ---------------------------------

// The minimap's columns. "fit" shows the whole history: one commit per slot
// (2 chars, Mermaid's `o-o-o`) when it fits, else 1 char a slot and several
// commits per slot (buckets). "detail" is 2 chars a commit from `start` (x).
// -> { zoom, scale (chars a slot), count, start, ranges: [[x0, x1), ...] }
export function slots({ n, width, zoom = "fit", start = 0 }) {
  width = Math.max(1, Math.floor(width));
  if (zoom === "fit" && n * 2 > width) {
    const count = Math.min(n, width);
    const ranges = Array.from({ length: count }, (_, c) => [Math.floor((c * n) / count), Math.floor(((c + 1) * n) / count)]);
    return { zoom, scale: 1, count, start: 0, ranges };
  }
  const count = Math.min(n, Math.floor(width / 2));
  start = zoom === "fit" ? 0 : Math.max(0, Math.min(n - count, Math.floor(start)));
  return { zoom, scale: 2, count, start, ranges: Array.from({ length: count }, (_, c) => [start + c, start + c + 1]) };
}

// The slot showing x, or -1 when it is off the map.
export function slotOf(s, x) {
  if (!s.count || x < s.ranges[0][0] || x >= s.ranges[s.count - 1][1]) return -1;
  if (s.scale === 2) return x - s.start;
  let lo = 0, hi = s.count - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s.ranges[m][0] <= x) lo = m; else hi = m - 1; }
  return lo;
}

// ---- The map itself --------------------------------------------------------

// A commit's own mark, strongest first: HEAD, tag, pushed (a remote-tracking
// ref points at it), merge. null: a plain commit.
export function markOf(c) {
  if (c.refs.head) return { ch: "@", role: "head" };
  if (c.refs.tags.length) return { ch: "$", role: "tag" };
  if (c.refs.remotes.length) return { ch: "^", role: "remote" };
  if (c.merge) return { ch: "+", role: "merge" };
  return null;
}
const DENSITY = (k) => (k >= 6 ? "#" : k >= 2 ? "O" : "o");

// The minimap as text: one row per lane plus a ruler. `view` is the [first,
// last] commit the vertical list shows, `sel` the selected commit, `total` the
// whole history's size when only the newest part is loaded (the rest is drawn
// `.` "unexplored", like an unrevealed Terraria map).
// -> { rows: [{ text, roles: [role per char] }], ruler, inView: [bool per char] }
// Roles: lane (the lane's colour), head, tag, remote, merge, unexplored, null.
export function mapGrid(commits, layout, s, { sel = 0, view = [0, 0], total = commits.length } = {}) {
  const n = commits.length, N = Math.max(n, total);
  const toI = (x) => N - 1 - x;
  // Per lane: how many chain cells cover each index (prefix sums), forks, merges.
  const cover = [], forks = [], merges = [];
  for (let l = 0; l < layout.lanes; l++) { cover.push(new Int32Array(n + 1)); forks.push(new Set()); merges.push(new Set()); }
  const diff = cover.map(() => new Int32Array(n + 1));
  for (const c of layout.chains) {
    if (c.lo <= c.hi) { diff[c.lane][c.lo]++; diff[c.lane][c.hi + 1]--; }
    if (c.fork >= 0) forks[c.lane].add(c.fork);
    if (c.merge >= 0) merges[c.lane].add(c.merge);
  }
  diff.forEach((d, l) => { let run = 0; for (let i = 0; i < n; i++) { run += d[i]; cover[l][i + 1] = cover[l][i] + (run > 0 ? 1 : 0); } });
  const rows = [];
  for (let l = 0; l < layout.lanes; l++) {
    const cells = s.ranges.map(([x0, x1]) => {
      const a = Math.max(0, toI(x1 - 1)), b = Math.min(n - 1, toI(x0)); // index range, inclusive
      if (a > b) return l === 0 ? { ch: ".", role: "unexplored" } : { ch: " ", role: null };
      let k = 0, mark = null, rank = 9, fork = false, merge = false;
      for (let i = a; i <= b; i++) {
        if (forks[l].has(i)) fork = true;
        if (merges[l].has(i)) merge = true;
        if (layout.lane[i] !== l) continue;
        k++;
        const m = markOf(commits[i]);
        const r = m ? "@$^+".indexOf(m.ch) : 9;
        if (r < rank) { rank = r; mark = m; }
      }
      if (k) return mark ? { ...mark, on: true } : { ch: DENSITY(k), role: "lane", on: true };
      if (fork || merge) return { ch: fork && merge ? "X" : fork ? "\\" : "/", role: "lane", on: true };
      if (cover[l][b + 1] - cover[l][a] > 0) return { ch: "-", role: "lane", on: true };
      return { ch: " ", role: null };
    });
    let text = "";
    const roles = [];
    cells.forEach((c, j) => {
      text += c.ch; roles.push(c.role);
      if (s.scale === 2) { const join = c.on && cells[j + 1]?.on; text += join ? "-" : " "; roles.push(join ? "lane" : null); }
    });
    rows.push({ text, roles });
  }
  const vx0 = N - 1 - view[1], vx1 = N - 1 - view[0], sx = N - 1 - sel;
  let ruler = "";
  const inView = [];
  for (const [x0, x1] of s.ranges) {
    const on = x0 <= vx1 && vx0 < x1, here = x0 <= sx && sx < x1;
    ruler += here ? "*" : on ? "=" : "-";
    inView.push(on);
    if (s.scale === 2) { ruler += on ? "=" : "-"; inView.push(on); }
  }
  return { rows, ruler, inView };
}

// ---- Viewport and picking ----------------------------------------------------

// Graph row -> the commit on it, or the next older one for a lane-only row.
export function rowCommits(rows) {
  const total = rows.reduce((k, r) => k + (r.commit ? 1 : 0), 0);
  const out = new Int32Array(rows.length);
  let seen = 0;
  rows.forEach((r, i) => { out[i] = r.commit ? seen++ : Math.min(seen, Math.max(0, total - 1)); });
  return out;
}

// The vertical list's scroll offset and height (px) -> [first, last] commit on screen.
export function visible({ offset, height, rowH, rowCommit }) {
  const n = rowCommit.length;
  if (!n) return [0, 0];
  const a = Math.max(0, Math.min(n - 1, Math.floor(offset / rowH)));
  const b = Math.max(a, Math.min(n - 1, Math.ceil((offset + height) / rowH) - 1));
  return [rowCommit[a], rowCommit[b]];
}

// Detail map window start so x stays `margin` slots inside it.
export function follow(start, x, count, N, margin = 4) {
  if (x < start + margin) start = x - margin;
  else if (x > start + count - 1 - margin) start = x - count + 1 + margin;
  return Math.max(0, Math.min(Math.max(0, N - count), start));
}

// A click on the map (char column, lane row) -> commit index: the lane's
// newest commit in that slot, else the slot's newest commit. May be past the
// loaded commits (unexplored history): the panel loads that far first.
export function pick(s, layout, { char, lane, total }) {
  if (!s.count) return 0;
  const slot = Math.max(0, Math.min(s.count - 1, Math.floor(char / s.scale)));
  const [x0, x1] = s.ranges[slot];
  const N = Math.max(total, layout.lane.length);
  const a = N - x1, b = N - 1 - x0;
  for (let i = a; i <= b && i < layout.lane.length; i++) if (layout.lane[i] === lane) return i;
  return a;
}

// ---- Navigation ----------------------------------------------------------------

// Places worth jumping to: branch tips (local branches and HEAD) and pushes
// (a remote-tracking ref points there: what the remote has seen).
export function marks(commits) {
  const tips = [], pushes = [];
  commits.forEach((c, i) => {
    const b = c.refs.branches[0] ?? (c.refs.detached ? "HEAD" : null);
    if (b) tips.push({ i, name: c.refs.branch ?? b });
    if (c.refs.remotes.length) pushes.push({ i, name: c.refs.remotes[0] });
  });
  return { tips, pushes };
}

// Next (dir 1: older) or previous (dir -1: newer) entry of a sorted index list
// from `at`, wrapping around. `at` itself when the list is empty.
export function step(list, at, dir) {
  if (!list.length) return at;
  if (dir > 0) return list.find((i) => i > at) ?? list[0];
  return [...list].reverse().find((i) => i < at) ?? list[list.length - 1];
}

// PageUp / PageDown: a screenful less one row of overlap.
export const page = (at, onScreen, dir, n) => Math.max(0, Math.min(n - 1, at + dir * Math.max(1, onScreen - 1)));

// ---- The miner -------------------------------------------------------------------

// A mine shaft `height` rows deep, top to bottom through the Terraria strata.
export const shaft = (height) => Array.from({ length: height }, (_, r) => STRATA[Math.floor((r * STRATA.length) / height)]);

// Where the miner stands in the shaft for the selected commit `at` of `total`.
export function miner(at, total, height) {
  const row = total <= 1 ? 0 : Math.max(0, Math.min(height - 1, Math.floor((at / total) * height)));
  return { row, stratum: shaft(height)[row] };
}

// ---- Events at the selection -------------------------------------------------------

// What the selected commit holds: a merge is a door, a tag a chest.
export function events(c) {
  if (!c) return [];
  return [...(c.merge ? ["door"] : []), ...(c.refs.tags.length ? ["chest"] : [])];
}
// Events to play when the selection moves from `prevHash` onto `c`.
export const arrivals = (prevHash, c) => (c && c.hash !== prevHash ? events(c) : []);

// Pixel-art sprites, 7-bit: frames of rows; the last frame is the one that
// stays (the door open, the chest's loot out). The miner swings his pick.
export const SPRITES = {
  door: [
    [" .---. ", " |#=#| ", " |#o#| "],
    [" .---. ", " |\\=#| ", " |\\o#| "],
    [" .---. ", " |\\ =| ", " |\\ o| "],
    [" .---. ", " |\\  | ", " |\\ .| "],
  ],
  chest: [
    ["       ", "  ___  ", " [_$_] "],
    ["  ___  ", " /   \\ ", " [_$_] "],
    [" * $ * ", " /___\\ ", " [___] "],
    ["  $ $  ", " /___\\ ", " [___] "],
  ],
  miner: [
    ["@/"],
    ["@-"],
    ["@\\"],
    ["@-"],
  ],
};

// One entry per sprite row: `frames` for a native `.frames(list, ms)` when
// animated (null with animations off: draw `still`, nothing ticks).
export function sprite(kind, animated) {
  const f = SPRITES[kind];
  return f[0].map((_, y) => ({ frames: animated ? f.map((fr) => fr[y]) : null, still: f[f.length - 1][y] }));
}

// ---- Lazy loading --------------------------------------------------------------

// The most commits the panel ever asks `git log` for; past that the overview
// still counts the whole history (`rev-list --count`) but leaves it unexplored.
export const MAX_COMMITS = 20000;
export const CHUNK = 1000;
// `git log -n` to reach commit index `want` with `limit` loaded of `total`.
export function limitFor(limit, want, total) {
  if (want < limit || limit >= total) return limit;
  return Math.min(MAX_COMMITS, Math.max(limit + CHUNK, want + 200));
}
