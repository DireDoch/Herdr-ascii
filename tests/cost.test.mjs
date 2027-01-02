// Pricing, statusLine cache and real-vs-estimate tests: `node --test tests/`.
// Expected dollar figures are worked by hand from the dated table in
// ascii/mods/ascii/usage/prices.js (platform.claude.com/docs/en/about-claude/pricing).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "../ascii/mods/ascii/usage/prices.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ""} ${a} != ${b}`);

test("model ids: dated, Bedrock, Vertex and [1m] spellings normalize to one key", () => {
  assert.equal(P.normalizeModel("claude-opus-5-5"), "claude-opus-5-5");
  assert.equal(P.normalizeModel("claude-sonnet-4-5-20250929"), "claude-sonnet-4-5");
  assert.equal(P.normalizeModel("claude-opus-4-20250514"), "claude-opus-4");
  assert.equal(P.normalizeModel("us.anthropic.claude-sonnet-4-5-20250929-v1:0"), "claude-sonnet-4-5");
  assert.equal(P.normalizeModel("global.anthropic.claude-fable-5-2"), "claude-fable-5-2");
  assert.equal(P.normalizeModel("anthropic.claude-opus-5-5"), "claude-opus-5-5");
  assert.equal(P.normalizeModel("claude-opus-4-1@20250805"), "claude-opus-4-1");
  assert.equal(P.normalizeModel("Claude-Opus-4-6[1m]"), "claude-opus-4-6");
  assert.equal(P.normalizeModel(""), null);
  assert.equal(P.normalizeModel(null), null);
});

const rec = (model, o) => ({ model, input: 0, output: 0, cacheWrite: 0, cacheRead: 0, ...o });

test("cost: input, output, cache writes (5m / 1h) and cache reads at list price", () => {
  // Opus 5.5: $4 in, $20 out, $5 5m write, $8 1h write, $0.20 read per MTok.
  // 10*4 + 200*20 + 1000*5 + 5000*0.2 = 10040 µ$
  const base = rec("claude-opus-5-5", { input: 10, output: 200, cacheWrite: 1000, cacheRead: 5000 });
  near(P.costOf(base).usd, 0.01004, "unsplit writes priced as 5m");
  assert.equal(P.costOf(base).known, true);
  // Same reply, the write went to the 1h cache: 10*4 + 200*20 + 1000*8 + 5000*0.2
  near(P.costOf({ ...base, cacheWrite1h: 1000, cacheWrite5m: 0 }).usd, 0.01304, "1h writes");
  // Split 600 1h / 400 5m: 40 + 4000 + 600*8 + 400*5 + 1000
  near(P.costOf({ ...base, cacheWrite1h: 600, cacheWrite5m: 400 }).usd, 0.01184, "mixed writes");
  near(P.costOf(rec("claude-sonnet-4-5-20250929", { input: 1e6 })).usd, 3, "dated id priced");
});

test("cost: Haiku 5.5 over 100k prompt tokens, fast mode, US-only inference", () => {
  // Prompt 50k + 40k read = 90k: 50000*0.1 + 40000*0.01 + 1000*0.5 = 5900 µ$
  near(P.costOf(rec("claude-haiku-5-5", { input: 50000, cacheRead: 40000, output: 1000 })).usd, 0.0059);
  // Prompt 110k: 50000*0.5 + 60000*0.05 + 1000*2.5 = 30500 µ$
  near(P.costOf(rec("claude-haiku-5-5", { input: 50000, cacheRead: 60000, output: 1000 })).usd, 0.0305);
  // Opus 5.5 fast: $8 in, $40 out, reads at 0.05x of $8: 1000*8 + 1000*40 + 10000*0.4 = 52000 µ$
  near(P.costOf(rec("claude-opus-5-5", { input: 1000, output: 1000, cacheRead: 10000, speed: "fast" })).usd, 0.052);
  // Sonnet 5.5 has no fast price listed: standard price, flagged.
  near(P.costOf(rec("claude-sonnet-5-5", { input: 1e6, speed: "fast" })).usd, 2);
  near(P.costOf(rec("claude-opus-5-5", { input: 1e6, geo: "us" })).usd, 4.4, "1.1x US-only");
});

test("cost: unknown models are not guessed", () => {
  assert.deepEqual(P.costOf(rec("gpt-5-codex", { input: 1e6 })), { usd: 0, known: false });
  assert.deepEqual(P.costOf(rec("<synthetic>", {})), { usd: 0, known: false });
  assert.equal(P.priceFor("claude-3-opus-20240229"), null);
  assert.equal(P.priceFor("claude-opus-5-5").input, 4);
});

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as U from "../ascii/mods/ascii/usage/usagedata.js";
const F = fileURLToPath(new URL("./fixtures/", import.meta.url));
const HOME = F + "home";
const run = ([cmd, args]) => { try { return execFileSync(cmd, args, { encoding: "utf8" }); } catch (e) { return e.stdout ?? ""; } };
const fixtures = () => ({ claude: U.claudeRecords(run(U.claudeCommand(HOME, 100000))), codex: U.codexSessions(run(U.codexCommand(HOME, 100000))) });
const SPACES = [{ id: "app", name: "app", folders: ["/work/app/sub"] }, { id: "api", name: "api", folders: ["/work/api"] }];
const NOW = Date.parse("2026-12-18T12:00:00Z");

test("summary: estimated USD next to tokens, per space / agent / model; unknown models counted apart", () => {
  const sum = U.summarize({ ...fixtures(), spaces: SPACES, now: NOW });
  // msg_A opus 5.5: 10*4 + 200*20 + 1000*5 + 5000*0.2 = 10040 µ$
  // msg_B opus 5.5, 1h write: 4*4 + 50*20 + 500*8 + 6000*0.2 = 6216 µ$
  // msg_C haiku 5.5: 1*0.1 + 20*0.5 + 100*0.01 = 11.1 µ$
  near(sum.week.usd, 0.0162671, "week");
  near(sum.month.usd, 0.0162671, "month");
  assert.equal(sum.week.unpriced, 32000, "codex tokens: no price in the table");
  const space = Object.fromEntries(sum.bySpace.map((x) => [x.key, x.totals]));
  near(space.app.usd, 0.0162671);
  assert.equal(space.api.usd, 0);
  assert.equal(space.api.unpriced, 32000);
  const model = Object.fromEntries(sum.byModel.map((x) => [x.key, x.totals]));
  near(model["claude-opus-5-5"].usd, 0.016256);
  near(Object.fromEntries(sum.byAgent.map((x) => [x.key, x.totals])).claude.usd, 0.0162671);
});

test("spaceTotals: pure per-space tokens + USD over a window (for budgets)", () => {
  const { claude, codex } = fixtures();
  const rows = U.spaceTotals({ claude, codex, spaces: SPACES, now: NOW, since: NOW - 3600000 });
  // Only msg_B (11:30) and msg_C (11:31) are in the last hour; codex's last total is 09:00+.
  const app = rows.find((x) => x.key === "app");
  assert.equal(app.totals.total, 6554 + 121);
  near(app.totals.usd, 0.0062271);
  assert.equal(app.space.name, "app");
});

const SL = (n) => readFileSync(F + `statusline/${n}.json`, "utf8");
const T0 = Date.parse("2026-12-18T10:00:00Z"); // 1797588000000, before both resets

test("statusLine JSON -> usagebar cache: same shape the panel already reads", () => {
  const cache = U.statusLineLimits(SL("max"), T0);
  assert.deepEqual(cache, {
    fiveHour: { usedPercentage: 23.5, resetsAt: 1797600000, windowMinutes: 300 },
    sevenDay: { usedPercentage: 41.2, resetsAt: 1798000000, windowMinutes: 10080 },
    fetchedAtMs: T0, source: "herdr-ascii statusline",
  });
  const back = U.claudeLimits(JSON.stringify(cache));
  assert.deepEqual(back.windows.map((w) => [w.label, w.used, w.resetsAt]), [["5h", 23.5, 1797600000000], ["7d", 41.2, 1798000000000]]);
  assert.equal(back.ts, T0);
  assert.equal(U.statusLineLimits(SL("api"), T0), null, "API key / before the first reply: nothing to save");
  assert.equal(U.statusLineLimits("not json", T0), null);
});

test("statusLine: spend limit kept (gateway estimate), a missing window keeps the last one until it resets", () => {
  const prev = U.statusLineLimits(SL("max"), T0);
  const cache = U.statusLineLimits(SL("gateway"), T0 + 60000, prev);
  assert.equal(cache.fiveHour.usedPercentage, 90);
  assert.deepEqual(cache.sevenDay, prev.sevenDay, "7d absent this time: last known kept");
  assert.deepEqual(cache.spendLimit, { usedPercentage: 62.8, resetsAt: 1800000000, usedUsd: 314.12, limitUsd: 500, period: "monthly" });
  const later = U.statusLineLimits(SL("gateway"), 1798000000000 + 1, prev);
  assert.equal(later.sevenDay, undefined, "past its reset: dropped");
  assert.deepEqual(U.claudeLimits(JSON.stringify(cache)).spend, { used: 62.8, resetsAt: 1800000000000, usedUsd: 314.12, limitUsd: 500, period: "monthly" });
});

test("limits view: real figures while the cache is fresh, the labelled estimate when stale or absent", () => {
  const limits = U.claudeLimits(JSON.stringify(U.statusLineLimits(SL("max"), T0)));
  const block = { start: T0, end: T0 + 5 * 3600000, ofPeak: 0.5 };
  const fresh = U.limitsView({ limits, block, now: T0 + 5 * 60000 });
  assert.equal(fresh.source, "real");
  assert.equal(fresh.state, "fresh");
  assert.equal(fresh.age, 5 * 60000);
  assert.deepEqual(fresh.windows.map((w) => w.label), ["5h", "7d"]);
  assert.equal(fresh.estimate, null, "no estimate shown over real data");
  const stale = U.limitsView({ limits, block, now: T0 + U.LIMITS_FRESH_MS + 1 });
  assert.equal(stale.source, "estimate");
  assert.equal(stale.state, "stale");
  assert.deepEqual(stale.windows.map((w) => w.label), ["5h", "7d"], "still shown, as last known");
  assert.equal(stale.estimate, block);
  const absent = U.limitsView({ limits: null, block, now: T0 });
  assert.deepEqual([absent.source, absent.state, absent.age, absent.windows, absent.estimate], ["estimate", "absent", null, [], block]);
});

test("limits view: a window past its reset is not shown as used", () => {
  const limits = U.claudeLimits(JSON.stringify(U.statusLineLimits(SL("max"), T0)));
  // 5h resets at 1797600000 s; 1 s later, read 10 minutes after the cache: still fresh.
  const now = 1797600001000;
  const limits2 = { ...limits, ts: now - 600000 };
  const v = U.limitsView({ limits: limits2, block: null, now });
  assert.deepEqual(v.windows.map((w) => w.label), ["7d"]);
  assert.deepEqual(v.resetSince, ["5h"]);
  assert.equal(v.source, "real");
});

test("cost labels: dollars formatted, estimate vs bill spelled out per plan", () => {
  assert.equal(P.fmtUsd(0), "$0");
  assert.equal(P.fmtUsd(0.004), "<$0.01");
  assert.equal(P.fmtUsd(0.0162671), "$0.02");
  assert.equal(P.fmtUsd(12.345), "$12.35");
  assert.equal(P.fmtUsd(1234.5), "$1,235");
  const sub = P.costNote({ plan: "max", billing: "stripe_subscription" });
  assert.match(sub, /^est\. \(API list price, 2026-12-18\)/);
  assert.match(sub, /max plan is a subscription: not billed per token/);
  assert.match(P.costNote({ plan: "pro", billing: null }), /subscription/);
  const api = P.costNote(null);
  assert.match(api, /not a bill/);
  assert.doesNotMatch(api, /subscription/);
});
