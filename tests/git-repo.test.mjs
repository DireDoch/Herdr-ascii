// A repository shown by several views at once: ascii/mods/ascii/git/repo.js on a real one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { H, cx } from "./herdr.mjs";
import { repo } from "./git-repo.mjs";

const { Repo } = await import("../ascii/mods/ascii/git/repo.js");
let watches = [];
H.watchFolder = () => { let end; const w = { live: true }, p = new Promise((ok) => { end = ok; }); watches.push(w); return Object.assign(p, { cancel() { w.live = false; end([]); } }); };
const live = () => watches.filter((w) => w.live).length;
const load = (r) => new Promise((ok) => r.load(cx(), (_cx, changed) => ok(changed)));
const files = (r) => JSON.stringify(r.status).match(/"path":"[^"]+"/g)?.length ?? 0;
const made = (t) => { watches = []; const g = repo(t); g.write("a", "1"); g.git("add", "."); g.git("commit", "-qm", "one"); return g; };

test("a view that closes leaves the others theirs; the last one stops everything", async (t) => {
  const r = new Repo(made(t).dir, null);
  r.attach(); await load(r);
  assert.equal(live(), 1);
  r.attach(); await load(r);
  r.detach();
  assert.ok(r.due(), "the one left looks again at once");
  await load(r);
  assert.equal(live(), 1);
  r.detach();
  assert.equal(live(), 0);
});

test("the answer of a load overtaken by another is dropped", async (t) => {
  const g = made(t), exec = H.exec, r = new Repo(g.dir, null);
  t.after(() => { H.exec = exec; });
  let go, held = false, told = 0;
  const gate = new Promise((ok) => { go = ok; }), slow = new Promise((ok) => {
    H.exec = async (c, a, o) => { const out = await exec(c, a, o); if (!held && a.includes("status")) { held = true; ok(); await gate; } return out; };
  });
  r.attach(); r.load(cx(), () => { told++; });
  await slow;
  g.write("a", "2"); g.write("b", "new");
  r.detach(); r.attach();
  await load(r);
  assert.equal(files(r), 2);
  go(); await new Promise((ok) => setTimeout(ok, 50));
  assert.deepEqual([files(r), told, r.loading], [2, 0, false]);
});
