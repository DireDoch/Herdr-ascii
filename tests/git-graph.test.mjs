// The commit graph: every parent/child link git knows, and none that it doesn't.
// The links are read back by following the drawn lines, row after row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createGraph } from "../ascii/mods/ascii/git/graph.js";
import { historyArgs, parseHistory } from "../ascii/mods/ascii/git/read.js";
import { repo } from "./git-repo.mjs";

// Follow each line down from the commit it leaves to the commit it reaches.
function follow(commits, rows) {
  const links = [], open = [];
  commits.forEach((c, i) => rows[i].out.forEach((lane) => {
    for (let j = i + 1; j < rows.length; j++) {
      if (rows[j].into.includes(lane)) { links.push(`${c.hash} ${commits[j].hash}`); return; }
      assert.ok(rows[j].through.includes(lane), `line of ${c.subject} breaks at row ${j}`);
    }
    open.push(c.hash);
  }));
  return { links: links.sort(), open };
}
// Nothing drawn that no commit started: what enters a row is what left the row above.
function unbroken(rows) {
  const below = (r) => [...new Set([...r.through, ...r.out])].sort((a, b) => a - b);
  rows.forEach((r, i) => {
    const above = [...r.through, ...r.into].sort((a, b) => a - b);
    assert.deepEqual(above, i ? below(rows[i - 1]) : [], `row ${i}`);
    assert.ok(!r.through.includes(r.lane), `row ${i}: a line runs through the commit`);
    assert.equal(r.width, Math.max(r.lane, ...r.through, ...r.into, ...r.out) + 1);
  });
}
const truth = (r) => r.git("rev-list", "--all", "--parents").split("\n")
  .flatMap((l) => { const [c, ...ps] = l.split(" "); return ps.map((p) => `${c} ${p}`); }).sort();

// Two roots, an octopus, a criss-cross merge and nine branches side by side.
function tangled(r) {
  const root = r.commit("root"), other = r.commit("other root");
  const tips = Array.from({ length: 9 }, (_, i) => r.commit(`b${i} two`, r.commit(`b${i} one`, root)));
  tips.forEach((h, i) => r.git("update-ref", `refs/heads/b${i}`, h));
  const octopus = r.commit("octopus", tips[0], tips[1], tips[2], other);
  const x = r.commit("x", octopus), y = r.commit("y", octopus);
  const xy = r.commit("xy", x, y), yx = r.commit("yx", y, x);
  r.git("update-ref", "refs/heads/main", r.commit("last", xy, yx));
}

test("every parent link of a tangled history is drawn, and no other", (t) => {
  const r = repo(t);
  tangled(r);
  const commits = parseHistory(r.run(historyArgs()).stdout);
  const rows = createGraph().append(commits);
  assert.equal(rows.length, commits.length);
  unbroken(rows);
  const { links, open } = follow(commits, rows);
  assert.deepEqual(links, truth(r));
  assert.deepEqual(open, []);
  assert.ok(Math.max(...rows.map((x) => x.width)) >= 9, "branches keep a lane each");
});

// Any history: each commit takes up to 4 parents among the older ones.
function random(seed, n) {
  let s = seed;
  const rnd = (k) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * k); };
  return Array.from({ length: n }, (_, i) => {
    const older = n - i - 1, parents = new Set();
    for (let k = [0, 1, 1, 1, 2, 2, 4][rnd(7)]; k > 0 && older; k--) parents.add(`c${i + 1 + rnd(Math.min(older, 12))}`);
    return { hash: `c${i}`, subject: `c${i}`, parents: [...parents] };
  });
}

test("two hundred random histories are drawn exactly", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const commits = random(seed, 60), rows = createGraph().append(commits);
    unbroken(rows);
    const { links, open } = follow(commits, rows);
    assert.deepEqual(links, commits.flatMap((c) => c.parents.map((p) => `${c.hash} ${p}`)).sort(), `seed ${seed}`);
    assert.deepEqual(open, []);
  }
});

test("loading more history adds rows without moving the ones on screen", () => {
  const commits = random(7, 90), graph = createGraph();
  const sliced = [...graph.append(commits.slice(0, 30)), ...graph.append(commits.slice(30, 31)), ...graph.append(commits.slice(31))];
  assert.deepEqual(sliced, createGraph().append(commits));
});

test("a parent that isn't loaded yet leaves its line open, never a guess", () => {
  const commits = [{ hash: "a", subject: "a", parents: ["b", "far"] }, { hash: "b", subject: "b", parents: ["further"] }];
  const { links, open } = follow(commits, createGraph().append(commits));
  assert.deepEqual(links, ["a b"]);
  assert.deepEqual(open, ["a", "b"]);
});

test("a straight history stays in one lane", () => {
  const rows = createGraph().append([{ hash: "a", parents: ["b"] }, { hash: "b", parents: ["c"] }, { hash: "c", parents: [] }]);
  assert.deepEqual(rows.map((r) => [r.lane, r.width]), [[0, 1], [0, 1], [0, 1]]);
});
