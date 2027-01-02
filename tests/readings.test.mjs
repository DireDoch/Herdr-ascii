// One reading of the logs for Usage and the budgets: ascii/mods/ascii/readings.js and scan.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { H, cx } from "./herdr.mjs";

const L = await import("../ascii/mods/ascii/usage/readings.js"), U = await import("../ascii/mods/ascii/usage/usagedata.js");
const B = await import("../ascii/mods/ascii/usage/budgetstate.js"), { spaceUsage } = await import("../ascii/mods/ascii/usage/budgets.js");
const home = mkdtempSync(join(tmpdir(), "readings-test-")), exec = H.exec;
test.after(() => rmSync(home, { recursive: true, force: true }));
H.home = home; H.appHome = join(home, "app");
mkdirSync(join(H.appHome, "mods"), { recursive: true });
symlinkSync(fileURLToPath(new URL("../ascii/mods/ascii", import.meta.url)), join(H.appHome, "mods/ascii"));
const logs = (dir, n, cwd = "/work/app") => {
  const at = join(home, ".claude/projects", dir); mkdirSync(at, { recursive: true });
  const line = (i) => JSON.stringify({ type: "assistant", message: { model: "claude-sonnet-4-5", id: `msg_${dir}${i}`, usage: { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 90, output_tokens: 5, speed: "standard" } }, requestId: `req_${dir}${i}`, timestamp: new Date(Date.now() - 1000).toISOString(), cwd, sessionId: dir });
  writeFileSync(join(at, "s.jsonl"), Array.from({ length: n }, (_, i) => line(i)).join("\n") + "\n");
};
const calls = (name) => seen.filter((c) => c === name).length;
let seen = [];
H.exec = async (c, a, o) => { seen.push(c); const r = await exec(c, a, { ...o }); return { ...r, stdout: r.stdout.slice(0, 8 << 20) }; };

test("more logs than Herdr takes from a program: every reply is counted", async () => {
  logs("big", 26000);
  const [c, a] = U.claudeCommand(home, 30), { spawnSync } = await import("node:child_process");
  assert.ok(spawnSync(c, a, { maxBuffer: 1 << 28 }).stdout.length > 8 << 20, "the test needs more than 8 MiB");
  const r = await L.reading(30);
  assert.deepEqual([r.sum.month.replies, r.partial, r.days], [26000, false, 30]);
  assert.equal(r.sum.month.total, 26000 * 105);
  const [s] = r.sum.bySession;
  assert.deepEqual([s.key, s.context.tokens], ["big", 100]);
  assert.ok(JSON.stringify(r).length < 20000, "totals, not replies");
});

test("asked by two at once, or soon after, it reads once", async () => {
  seen = [];
  const [x, y] = await Promise.all([L.reading(30), L.reading(8)]);
  assert.equal(x, y); assert.equal(calls("node"), 1);
  assert.equal(await L.reading(8, 60000), x); assert.equal(calls("node"), 1);
});

test("without Node: fewer days, and it says what is missing", async () => {
  const run = H.exec;
  H.exec = async (c, ...a) => { if (c === "node") throw new Error("program not found"); return run(c, ...a); };
  const r = await L.reading(30);
  assert.deepEqual([r.days, r.partial], [2, true]);
  logs("big", 100);
  const s = await L.reading(30);
  assert.deepEqual([s.days, s.partial, s.sum.month.replies], [30, false, 100]);
  H.exec = run;
});

test("a budget changed while the logs are read counts right after; other machines get nothing", async () => {
  H.spaces = [{ id: "far", name: "far", machine: "box", folder: "/work/app", tabs: [] }, { id: "here", name: "here", folder: "/work/app", tabs: [] }];
  assert.deepEqual(L.localSpaces().map((s) => s.id), ["here"]);
  B.saveConfig({ period: "daily", amount: 1e6 });
  const first = B.scan(true);
  B.saveConfig({ period: "weekly", amount: 1e4 });
  B.scan(true);
  await first;
  const [row] = B.rows();
  assert.deepEqual([row.id, row.period, row.used, row.level], ["here", "weekly", 10500, "over"]);
  assert.ok(H.said.length, "the warning is posted");
  // Two days read say nothing of a week.
  H.store["ascii.budgets.usage"] = { ...spaceUsage({ spaces: [] }), days: 2 };
  assert.deepEqual(B.rows(), []);
});
