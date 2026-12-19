// Parser tests that run without Herdr: `node --test tests/`.
// Fixtures: tests/fixtures (git output from a small synthetic repo, and a fake
// home with Claude Code / Codex logs). The usage tests run the same find/grep
// commands the panel runs, on the fake home.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as G from "../ascii/mods/ascii/gitdata.js";
import * as U from "../ascii/mods/ascii/usagedata.js";
import * as S from "../ascii/mods/ascii/scenes.js";

const F = fileURLToPath(new URL("./fixtures/", import.meta.url));
const read = (name) => readFileSync(F + name, "utf8");
const HOME = F + "home";
const run = ([cmd, args]) => { try { return execFileSync(cmd, args, { encoding: "utf8" }); } catch (e) { return e.stdout ?? ""; } };
const FOREVER = 100000; // days: fixture files never age out

test("graph: every git line kept, commits parsed", () => {
  const text = read("git-log-graph.txt");
  const rows = G.parseGraph(text, ["origin"]);
  assert.equal(rows.length, text.trim().split("\n").length);
  const commits = rows.filter((r) => r.commit);
  assert.equal(commits.length, 8);
  const head = commits.find((r) => r.commit.refs.head).commit;
  assert.equal(head.subject, "Hotfix");
  assert.equal(head.refs.branch, "main");
  const merge = commits.find((r) => r.commit.merge).commit;
  assert.equal(merge.parents.length, 2);
  assert.deepEqual(merge.refs.tags, ["v1.0"]);
  assert.ok(commits.at(-1).commit.root);
  // The lane prefix is exactly what git drew.
  assert.equal(rows[2].graph, "|/");
  assert.deepEqual(G.graphRuns("| * |").map((r) => [r.kind, r.lane]), [["edge", 0], ["space", -1], ["node", 1], ["space", -1], ["edge", 2]]);
});

test("refs: HEAD, branches with slashes, remotes, tags", () => {
  const r = G.parseRefs("HEAD -> claude/x, origin/main, origin/HEAD, tag: v2, feature/y", ["origin"]);
  assert.equal(r.branch, "claude/x");
  assert.deepEqual(r.branches, ["claude/x", "feature/y"]);
  assert.deepEqual(r.remotes, ["origin/main"]);
  assert.deepEqual(r.tags, ["v2"]);
  assert.ok(G.parseRefs("HEAD").detached);
});

test("show: merge stat against its first parent, root commit", () => {
  const m = G.parseShow(read("git-show-merge.txt"));
  assert.equal(m.parents.length, 2);
  assert.deepEqual(m.files, [{ path: "login.js", add: 2, del: 0, binary: false }]);
  const r = G.parseShow(read("git-show-root.txt"));
  assert.equal(r.parents.length, 0);
  assert.equal(r.files[0].path, "a.txt");
});

test("status + numstat: staged, unstaged, untracked, renames", () => {
  const s = G.parseStatus(read("git-status.z"));
  assert.equal(s.branch, "main");
  assert.deepEqual(s.staged.map((f) => f.code + " " + f.path).sort(), ["A s.txt", "R docs.txt"]);
  assert.equal(s.staged.find((f) => f.code === "R").from, "c.txt");
  assert.deepEqual(s.unstaged.map((f) => f.path), ["a.txt"]);
  assert.deepEqual(s.untracked.map((f) => f.path), ["untracked.txt"]);
  const staged = G.parseNumstat(read("git-numstat-staged.z"));
  assert.deepEqual(staged["s.txt"], { add: 1, del: 0, binary: false });
  assert.ok("docs.txt" in staged);
  assert.deepEqual(G.parseNumstat(read("git-numstat-unstaged.z"))["a.txt"], { add: 1, del: 0, binary: false });
  assert.deepEqual(G.parseStatus("## main...origin/main [ahead 2, behind 1]\0"), { ...G.parseStatus(""), branch: "main", upstream: "origin/main", ahead: 2, behind: 1 });
});

test("stat bar and strata", () => {
  assert.deepEqual(G.statBar(3, 1, 8, 4), { plus: "++++++", minus: "--" });
  assert.deepEqual(G.statBar(1, 0, 8, 100), { plus: "+", minus: "" }); // never less than one cell
  assert.equal(G.stratum(0, 100), "surface");
  assert.equal(G.stratum(99, 100), "underworld");
});

test("claude: dedup per reply, usage keys only from message.usage, ignores tool input and tool results", () => {
  const recs = U.claudeRecords(run(U.claudeCommand(HOME, FOREVER)));
  assert.equal(recs.length, 3, "msg_A once, msg_B, msg_C (sidechain)");
  const a = recs[0];
  assert.deepEqual([a.model, a.input, a.output, a.cacheWrite, a.cacheRead, a.cwd, a.session], ["claude-opus-5-5", 10, 200, 1000, 5000, "/work/app", "s1"]);
  assert.ok(recs[2].sidechain);
  assert.equal(recs[1].cwd, "/work/app/sub");
});

test("claude: live sessions, plan (no e-mail), statusLine limits", () => {
  const live = U.claudeLive(run(U.claudeSessionsCommand(HOME)));
  assert.deepEqual(live, [{ session: "s1", cwd: "/work/app", name: "Fix the login", status: "busy", startedAt: 1797588000000 }]);
  const planText = run(U.claudePlanCommand(HOME));
  assert.ok(!planText.includes("@"), "never reads the e-mail");
  assert.deepEqual(U.claudePlan(planText), { plan: "max", tier: "default_claude_max_5x", billing: "stripe_subscription" });
  const lim = U.claudeLimits(readFileSync(U.claudeLimitsPath(HOME), "utf8"));
  assert.deepEqual(lim.windows.map((w) => [w.label, w.used, w.resetsAt]), [["5h", 42, 1797600000000], ["7d", 12.5, 1798000000000]]);
});

test("codex: cumulative totals, newest rate limits", () => {
  const [s] = U.codexSessions(run(U.codexCommand(HOME, FOREVER)));
  assert.equal(s.cwd, "/work/api");
  assert.equal(s.model, "gpt-5-codex");
  assert.equal(s.total.total_tokens, 32000);
  assert.equal(s.limits.plan, "plus");
  assert.deepEqual(s.limits.windows.map((w) => [w.label, w.used, w.resetsAt]), [["5h", 24, 1797592000000], ["7d", 6, 1798000000000]]);
});

test("summary: per space, per agent, 5h block vs peak, session context", () => {
  const claude = U.claudeRecords(run(U.claudeCommand(HOME, FOREVER)));
  const codex = U.codexSessions(run(U.codexCommand(HOME, FOREVER)));
  const now = Date.parse("2026-12-18T12:00:00Z");
  const spaces = [{ id: "app", name: "app", folders: ["/work/app/sub"] }, { id: "api", name: "api", folders: ["/work/api"] }];
  const sum = U.summarize({ claude, codex, spaces, now });
  const by = Object.fromEntries(sum.bySpace.map((x) => [x.key, x.totals.total]));
  // /work/app sessions sit above the space's /work/app/sub pane: still that space.
  assert.equal(by.app, 6210 + 6554 + 121);
  assert.equal(by.api, 32000);
  assert.deepEqual(sum.byAgent.map((x) => x.key).sort(), ["claude", "codex"]);
  assert.ok(sum.block && sum.block.ofPeak > 0 && sum.block.ofPeak <= 1);
  assert.equal(U.sessionContext(claude, "s1").tokens, 4 + 6000 + 500);
  const m = U.matchSessions([{ address: "t1", cwd: "/work/app" }], U.claudeLive(run(U.claudeSessionsCommand(HOME))));
  assert.equal(m.get("t1").session, "s1");
  assert.ok(m.get("t1").exact);
});

test("format helpers", () => {
  assert.equal(U.fmt(999), "999");
  assert.equal(U.fmt(1234), "1.2k");
  assert.equal(U.fmt(12_400_000), "12.4M");
  assert.equal(U.until(Date.parse("2026-01-01T02:14:00Z"), Date.parse("2026-01-01T00:00:00Z")), "2h 14m");
  assert.equal(U.spark([0, 5, 10]), " +@");
  assert.equal(U.windowLabel(300), "5h");
  assert.equal(U.windowLabel(10080), "7d");
});

test("scenes: every palette, any width, 7-bit, same size every time", () => {
  for (const id of ["gothic", "gothic-dark", "gothic-light", "dungeon", "dungeon-light", "forest", "forest-dark", "crt", "crt-light", "ascii", "nope"]) {
    const name = S.sceneFor(id);
    assert.ok(name in S.SCENES, id);
    for (const cols of [8, 40, 97, 200]) {
      const rows = S.drawScene(name, cols, 7);
      assert.equal(rows.length, 7);
      for (const runs of rows) {
        const line = runs.map((r) => r.text).join("");
        assert.equal(line.length, Math.max(8, cols), `${name} ${cols}`);
        assert.ok(/^[\x20-\x7e]*$/.test(line), `${name}: 7-bit only`);
        for (const r of runs) if (r.anim) assert.ok(r.anim.every((f) => f.length === r.text.length), `${name}: frames keep width`);
      }
    }
  }
  assert.equal(S.sceneFor("gothic-light"), "church");
  assert.equal(S.sceneFor("crt-dark"), "crt");
  assert.equal(S.sceneFor("nope"), "dungeon");
});

test("claude: 5m/1h cache-write split, speed and inference geo from message.usage only", () => {
  const recs = U.claudeRecords(run(U.claudeCommand(HOME, FOREVER)));
  const b = recs[1];
  assert.deepEqual([b.cacheWrite, b.cacheWrite1h, b.cacheWrite5m, b.speed, b.geo], [500, 500, 0, "standard", "global"]);
  const a = recs[0];
  assert.equal(a.cacheWrite1h, undefined, "no split logged: left out, priced as 5m");
  assert.equal(a.speed, undefined);
});
