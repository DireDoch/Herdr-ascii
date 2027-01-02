// Space token budgets: pure logic from ascii/mods/ascii/usage/budgets.js. `node --test tests/`.
// Times are built with local Date constructors so the tests hold in any TZ.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../ascii/mods/ascii/usage/budgets.js";

const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

test("period: daily runs local midnight to midnight", () => {
  const w = B.periodWindow("daily", at(2026, 12, 18, 15, 30));
  assert.equal(w.start, at(2026, 12, 18));
  assert.equal(w.end, at(2026, 12, 19));
  // Exactly midnight belongs to the new day.
  assert.equal(B.periodWindow("daily", at(2026, 12, 19)).start, at(2026, 12, 19));
});

test("period: weekly starts Monday local midnight", () => {
  // 2026-12-18 is a Friday; its week began Monday 14th.
  const w = B.periodWindow("weekly", at(2026, 12, 18, 9));
  assert.equal(w.start, at(2026, 12, 14));
  assert.equal(w.end, at(2026, 12, 21));
  // Sunday night is still the same week; Monday 00:00 starts the next.
  assert.equal(B.periodWindow("weekly", at(2026, 12, 20, 23, 59)).start, at(2026, 12, 14));
  assert.equal(B.periodWindow("weekly", at(2026, 12, 21)).start, at(2026, 12, 21));
  // Across a month/year edge.
  assert.equal(B.periodWindow("weekly", at(2027, 1, 2)).start, at(2026, 12, 28));
});

test("config: missing or broken gives the defaults", () => {
  for (const raw of [undefined, null, "", "{not json", 42, []]) {
    const { config } = B.parseConfig(raw);
    assert.deepEqual(config, { period: "daily", amount: 0, thresholds: [80, 100], spaces: {} });
  }
  assert.equal(B.parseConfig("{not json").errors.length, 1);
});

test("config: valid fields kept, bad ones replaced and reported", () => {
  const { config, errors } = B.parseConfig({
    period: "weekly", amount: 5e6, thresholds: [100, 50, 80, 80],
    spaces: { s1: { amount: 2e6 }, s2: { amount: 0, period: "daily" }, s3: { amount: -4 }, s4: "x", s5: { period: "monthly" } },
  });
  assert.equal(config.period, "weekly");
  assert.equal(config.amount, 5e6);
  assert.deepEqual(config.thresholds, [50, 80, 100]);
  assert.deepEqual(config.spaces, { s1: { amount: 2e6 }, s2: { amount: 0, period: "daily" } });
  assert.equal(errors.length, 3); // s3 amount, s4, s5 period
  // JSON text works too; amounts round to whole tokens; thresholds out of range dropped.
  const t = B.parseConfig('{"amount": 1234.6, "thresholds": [0, 80, 5000, "x"], "period": "hourly"}');
  assert.equal(t.config.amount, 1235);
  assert.deepEqual(t.config.thresholds, [80]);
  assert.equal(t.config.period, "daily");
  assert.equal(t.errors.length, 2); // thresholds, period
});

test("config: a space's budget falls back to the default", () => {
  const { config } = B.parseConfig({ period: "weekly", amount: 3e6, spaces: { a: { amount: 1e6 }, b: { amount: 0 }, c: { period: "daily" } } });
  assert.deepEqual(B.budgetFor(config, "a"), { period: "weekly", amount: 1e6 });
  assert.deepEqual(B.budgetFor(config, "b"), { period: "weekly", amount: 0 }); // 0: no budget
  assert.deepEqual(B.budgetFor(config, "c"), { period: "daily", amount: 3e6 });
  assert.deepEqual(B.budgetFor(config, "zz"), { period: "weekly", amount: 3e6 });
});

const rec = (ts, cwd, tokens, extra = {}) => ({ agent: "claude", ts, cwd, input: tokens, output: 0, cacheWrite: 0, cacheRead: 0, ...extra });
const SPACES = [
  { id: "web", name: "web", folders: ["/p/web"] },
  { id: "api", name: "api", folders: ["/p/api", "/p/shared"] },
  { id: "idle", name: "idle", folders: ["/p/idle"] },
];
const NOW = at(2026, 12, 18, 15);

test("aggregate: tokens per space inside each space's own period", () => {
  const claude = [
    rec(at(2026, 12, 18, 9), "/p/web/src", 600),        // today, web (subfolder)
    rec(at(2026, 12, 18, 10), "/p/web", 400, { output: 100, cacheRead: 50, cacheWrite: 25 }), // all four kinds count
    rec(at(2026, 12, 17, 23, 59), "/p/web", 9999),      // yesterday: outside web's daily window
    rec(at(2026, 12, 15, 12), "/p/api", 700),           // Tuesday: inside api's week
    rec(at(2026, 12, 18, 1), "/p/shared", 300),         // api's second folder
    rec(at(2026, 12, 13, 12), "/p/api", 5000),          // last Sunday: before the week
    rec(at(2026, 12, 18, 2), "/elsewhere", 123),        // no space
  ];
  const codex = [{ file: "r1", cwd: "/p/web", ts: at(2026, 12, 18, 11), total: { input_tokens: 1000, cached_input_tokens: 400, output_tokens: 50 } }];
  const { config } = B.parseConfig({ amount: 2000, spaces: { api: { period: "weekly", amount: 1000 }, idle: { amount: 0 } } });
  const rows = B.spaceBudgets({ claude, codex, spaces: SPACES, config, now: NOW });
  const web = rows.find((r) => r.id === "web"), api = rows.find((r) => r.id === "api");
  assert.equal(web.used, 600 + 575 + 1050);
  assert.equal(web.amount, 2000);
  assert.equal(web.window.start, at(2026, 12, 18));
  assert.equal(api.used, 1000);
  assert.equal(api.period, "weekly");
  assert.equal(api.frac, 1);
  // A space with amount 0 has no budget and isn't listed.
  assert.equal(rows.find((r) => r.id === "idle"), undefined);
});

test("level: ok under the first threshold, near past it, over at 100%", () => {
  const th = [80, 100];
  assert.equal(B.levelOf(0.5, th), "ok");
  assert.equal(B.levelOf(0.8, th), "near");
  assert.equal(B.levelOf(0.99, th), "near");
  assert.equal(B.levelOf(1, th), "over");
  assert.equal(B.levelOf(3, th), "over");
  assert.equal(B.levelOf(0.6, [50, 100]), "near");
  assert.equal(B.levelOf(0.9, [100]), "ok");
  // Highest threshold reached (null if none).
  assert.equal(B.reached(0.85, [50, 80, 100]), 80);
  assert.equal(B.reached(0.1, [50, 80, 100]), null);
  assert.equal(B.reached(1.2, [50, 80, 100]), 100);
});

const row = (id, frac, start = at(2026, 12, 18), th = [80, 100]) =>
  ({ id, name: id.toUpperCase(), period: "daily", window: { start }, amount: 1000, used: Math.round(frac * 1000), frac, reached: B.reached(frac, th) });

test("warnings: once per threshold per period, highest jump only", () => {
  let warned = {};
  let r = B.pendingWarnings([row("web", 0.5)], warned);
  assert.deepEqual(r.warnings, []);
  r = B.pendingWarnings([row("web", 0.82)], r.warned);
  assert.deepEqual(r.warnings.map((w) => [w.id, w.threshold]), [["web", 80]]);
  // Same scan again (or a second sidebar): nothing new.
  r = B.pendingWarnings([row("web", 0.9)], r.warned);
  assert.deepEqual(r.warnings, []);
  r = B.pendingWarnings([row("web", 1.05)], r.warned);
  assert.deepEqual(r.warnings.map((w) => w.threshold), [100]);
  warned = r.warned;
  // From nothing straight past both: one warning, the 100% one.
  r = B.pendingWarnings([row("api", 1.3)], {});
  assert.deepEqual(r.warnings.map((w) => [w.id, w.threshold]), [["api", 100]]);
  // A new period starts clean.
  r = B.pendingWarnings([row("web", 0.85, at(2026, 12, 19))], warned);
  assert.deepEqual(r.warnings.map((w) => w.threshold), [80]);
});

test("warnings: raising the budget re-arms; gone spaces are forgotten", () => {
  let r = B.pendingWarnings([row("web", 0.9)], {});
  assert.equal(r.warnings.length, 1);
  r = B.pendingWarnings([row("web", 0.45)], r.warned); // budget doubled
  assert.equal(r.warnings.length, 0);
  r = B.pendingWarnings([row("web", 0.81)], r.warned);
  assert.deepEqual(r.warnings.map((w) => w.threshold), [80]);
  r = B.pendingWarnings([], r.warned);
  assert.deepEqual(r.warned, {});
});

test("warning text: says space, percent, tokens, period", () => {
  const n = B.warningText({ ...row("web", 1.05), threshold: 100 });
  assert.equal(n.level, "error");
  assert.match(n.title, /WEB/);
  assert.match(n.body, /1\.1k \/ 1k tokens today/);
  const m = B.warningText({ ...row("web", 0.82), period: "weekly", threshold: 80 });
  assert.equal(m.level, "warning");
  assert.match(m.title, /80%/);
  assert.match(m.body, /this week/);
});

import { SKINS } from "../ascii/mods/ascii/base/art.js";
const skinBar = (id) => SKINS.find((s) => s.id === id).bar;

test("bar: every skin draws exactly width cells between its brackets", () => {
  for (const s of SKINS) for (const w of [1, 6, 10, 17]) for (const f of [0, 0.01, 0.33, 0.5, 0.999, 1, 2.5]) {
    const p = B.barParts(f, w, s.bar);
    assert.equal([...p.fill].length + [...p.empty].length, w, `${s.id} ${w} ${f}`);
    assert.equal([...B.barText(f, w, s.bar)].length, w + [...s.bar.l].length + [...s.bar.r].length);
  }
});

test("bar: ascii and rogue fill whole cells; over 100% stays full", () => {
  assert.equal(B.barText(0, 8, skinBar("ascii")), "[........]");
  assert.equal(B.barText(0.5, 8, skinBar("ascii")), "[####....]");
  assert.equal(B.barText(0.62, 8, skinBar("ascii")), "[#####...]");
  assert.equal(B.barText(1.7, 8, skinBar("ascii")), "[########]");
  assert.equal(B.barText(0.25, 8, skinBar("rogue")), "[$$......]");
  assert.equal(B.barText(0.5, 6, skinBar("crt")), "<===--->");
});

test("bar: block skins use partial cells (eighths, shades)", () => {
  // 10 cells at 6%: 0.6 of a cell -> 4/8 -> ▌
  assert.equal(B.barParts(0.06, 10, skinBar("tui")).fill, "▌");
  assert.equal(B.barParts(0.55, 10, skinBar("tui")).fill, "█████▌");
  assert.equal(B.barParts(0.5, 10, skinBar("tui")).fill, "█████");
  // DOS shades: ▒ for a third, ▓ for two thirds, on a ░ track.
  assert.equal(B.barText(0.45, 6, skinBar("dos")), "██▓░░░");
  assert.equal(B.barText(0.4, 6, skinBar("dos")), "██▒░░░");
  // Tiny but non-zero usage never reads as empty on a block skin... unless it rounds below the first part.
  assert.equal(B.barParts(0.001, 10, skinBar("tui")).fill, "");
});

test("usage snapshot: per space per period; stale after midnight; config applied at draw time", () => {
  const claude = [rec(at(2026, 12, 18, 9), "/p/web", 600), rec(at(2026, 12, 16, 9), "/p/web", 400)];
  const snap = B.spaceUsage({ claude, spaces: SPACES, now: NOW });
  assert.deepEqual(snap.used.web, { daily: 600, weekly: 1000 });
  assert.equal(snap.used.idle, undefined);
  assert.ok(JSON.parse(JSON.stringify(snap)).windows.daily.start); // survives shared state
  const daily = B.parseConfig({ amount: 1000 }).config, weekly = B.parseConfig({ amount: 1000, period: "weekly" }).config;
  assert.equal(B.budgetRows(snap, SPACES, daily, NOW).find((r) => r.id === "web").used, 600);
  assert.equal(B.budgetRows(snap, SPACES, weekly, NOW).find((r) => r.id === "web").level, "over");
  // Spaces with no usage still get a bar (at 0).
  assert.equal(B.budgetRows(snap, SPACES, daily, NOW).find((r) => r.id === "idle").used, 0);
  // Next morning, before the next scan: today's count is 0, the week's still holds.
  const tomorrow = at(2026, 12, 19, 8);
  assert.equal(B.budgetRows(snap, SPACES, daily, tomorrow).find((r) => r.id === "web").used, 0);
  assert.equal(B.budgetRows(snap, SPACES, weekly, tomorrow).find((r) => r.id === "web").used, 1000);
  // No snapshot yet: no rows.
  assert.deepEqual(B.budgetRows(null, SPACES, daily, NOW), []);
});

test("ui helpers: amount ladder, typed amounts, how far back to scan", () => {
  assert.equal(B.stepAmount(10e6, 1), 20e6);
  assert.equal(B.stepAmount(10e6, -1), 5e6);
  assert.equal(B.stepAmount(0, -1), 0);
  assert.equal(B.stepAmount(7e6, 1), 10e6); // off-ladder value goes to the next rung
  assert.equal(B.stepAmount(7e6, -1), 5e6);
  assert.equal(B.stepAmount(5e9, 1), 5e9); // top
  assert.equal(B.parseAmount("2.5m"), 2.5e6);
  assert.equal(B.parseAmount("750k"), 750000);
  assert.equal(B.parseAmount("12"), 12e6); // bare number: millions
  assert.equal(B.parseAmount("0"), 0);
  assert.equal(B.parseAmount("1b"), 1e9);
  assert.equal(B.parseAmount("x"), null);
  assert.equal(B.parseAmount(""), null);
  const daily = B.parseConfig({}).config;
  assert.equal(B.scanDays(daily), 2);
  assert.equal(B.scanDays(B.parseConfig({ spaces: { a: { period: "weekly" } } }).config), 8);
  assert.equal(B.hasBudgets(daily), false); // off until set: nothing scanned, no bar, no warning
  assert.equal(B.hasBudgets(B.parseConfig({ amount: 1e7 }).config), true);
  assert.equal(B.hasBudgets(B.parseConfig({ amount: 0, spaces: { a: { amount: 5 } } }).config), true);
});
