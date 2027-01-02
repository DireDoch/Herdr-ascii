// Space token budgets, pure logic: no herdr imports, so tests/ run it under node.
// Token counts come from usagedata.js (local agent logs); budgetstate.js does the
// scanning, warnings and storage; the sidebar and the budgets popup draw.

import { spaceFor, tokensOf, fmt, allRecords } from "./usagedata.js";

// A budget period: daily (local midnight to midnight) or weekly (Monday 00:00 local).
// Built from calendar fields, not +24h, so a DST change keeps the edges at midnight.
export function periodWindow(period, now = Date.now()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === "weekly") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const start = d.getTime();
  d.setDate(d.getDate() + (period === "weekly" ? 7 : 1));
  return { period: period === "weekly" ? "weekly" : "daily", start, end: d.getTime() };
}

export const PERIODS = ["daily", "weekly"];
export const DEFAULTS = Object.freeze({ period: "daily", amount: 0, thresholds: [80, 100], spaces: {} });

const isAmount = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;

// Shared value or JSON text -> { config, errors }. Never throws: anything invalid
// falls back to the default and is named in `errors`.
//   { period: "daily"|"weekly", amount: tokens (0 = no budget),
//     thresholds: [percent...] warn levels, spaces: { <space id>: { amount?, period? } } }
export function parseConfig(raw) {
  const errors = [];
  let obj = raw;
  if (typeof raw === "string") {
    if (raw.trim()) { try { obj = JSON.parse(raw); } catch (e) { errors.push(`not JSON: ${e.message}`); obj = null; } }
    else obj = null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) obj = {};
  const config = { period: DEFAULTS.period, amount: DEFAULTS.amount, thresholds: [...DEFAULTS.thresholds], spaces: {} };
  if ("period" in obj) { if (PERIODS.includes(obj.period)) config.period = obj.period; else errors.push(`period: ${JSON.stringify(obj.period)} is not daily or weekly`); }
  if ("amount" in obj) { if (isAmount(obj.amount)) config.amount = Math.round(obj.amount); else errors.push(`amount: ${JSON.stringify(obj.amount)} is not a token count`); }
  if ("thresholds" in obj) {
    const list = Array.isArray(obj.thresholds) ? obj.thresholds : [];
    const ok = list.filter((p) => typeof p === "number" && p > 0 && p <= 1000);
    if (ok.length !== list.length || !Array.isArray(obj.thresholds)) errors.push("thresholds: percents between 1 and 1000");
    if (ok.length) config.thresholds = [...new Set(ok.map(Math.round))].sort((a, b) => a - b);
  }
  for (const [id, s] of Object.entries(obj.spaces && typeof obj.spaces === "object" ? obj.spaces : {})) {
    if (!s || typeof s !== "object") { errors.push(`spaces.${id}: not an object`); continue; }
    const out = {};
    let bad = false;
    if ("amount" in s && s.amount != null) { if (isAmount(s.amount)) out.amount = Math.round(s.amount); else bad = true; }
    if ("period" in s && s.period != null) { if (PERIODS.includes(s.period)) out.period = s.period; else bad = true; }
    if (bad) { errors.push(`spaces.${id}: bad amount or period`); continue; }
    if (Object.keys(out).length) config.spaces[id] = out;
  }
  return { config, errors };
}

// The budget a space runs under: its own amount/period, else the default's.
export function budgetFor(config, spaceId) {
  const own = config.spaces[spaceId] ?? {};
  return { period: own.period ?? config.period, amount: own.amount ?? config.amount };
}

// "ok" below the first warning threshold, "near" once one under 100% is reached, "over" at 100%.
export function levelOf(frac, thresholds) {
  if (frac >= 1) return "over";
  return thresholds.some((p) => p < 100 && frac * 100 >= p) ? "near" : "ok";
}

// The highest threshold (percent) `frac` has reached, or null.
export function reached(frac, thresholds) {
  let best = null;
  for (const p of thresholds) if (frac * 100 >= p) best = p;
  return best;
}

// One scan's result, small enough for shared state: tokens per space in the
// current daily and weekly windows. spaces: [{ id, name, folders }] as usage.js builds them.
// -> { at, windows: { daily, weekly }, used: { <space id>: { daily, weekly } } }
export function spaceUsage({ claude = [], codex = [], spaces = [], now = Date.now() }) {
  const windows = Object.fromEntries(PERIODS.map((p) => [p, periodWindow(p, now)]));
  const used = {};
  // Codex sessions count whole, at their last token event (allRecords).
  for (const r of allRecords({ claude, codex })) {
    const s = spaceFor(r.cwd, spaces);
    if (!s) continue;
    for (const p of PERIODS) {
      if (r.ts < windows[p].start || r.ts >= windows[p].end) continue;
      used[s.id] ??= { daily: 0, weekly: 0 };
      used[s.id][p] += tokensOf(r);
    }
  }
  return { at: now, windows, used };
}

// Every space with a budget (amount > 0), against a usage snapshot and the config
// as it is now. A snapshot from an earlier window (midnight passed) counts as 0.
// -> [{ id, name, period, window, amount, used, frac, level, reached }]
export function budgetRows(usage, spaces, config, now = Date.now()) {
  if (!usage) return [];
  return spaces.flatMap((s) => {
    const b = budgetFor(config, s.id);
    // A reading of a few days says nothing of a week.
    if (!b.amount || (usage.days ?? WEEK) < daysFor(b.period)) return [];
    const window = periodWindow(b.period, now);
    const fresh = usage.windows?.[b.period]?.start === window.start;
    const used = fresh ? usage.used?.[s.id]?.[b.period] ?? 0 : 0, frac = used / b.amount;
    return [{ id: s.id, name: s.name, period: b.period, window, amount: b.amount, used, frac,
      level: levelOf(frac, config.thresholds), reached: reached(frac, config.thresholds) }];
  });
}

// Both steps at once.
export const spaceBudgets = ({ config, now = Date.now(), spaces = [], ...logs }) =>
  budgetRows(spaceUsage({ ...logs, spaces, now }), spaces, config, now);

// Which warnings to post now, given what was already posted.
// warned: { <space id>: { start: period start, at: highest percent warned } } (kept in shared state).
// One warning per space per scan: the highest threshold newly reached. Falling
// back under a warned threshold (budget raised) re-arms it.
export function pendingWarnings(rows, warned = {}) {
  const next = {}, warnings = [];
  for (const r of rows) {
    const prev = warned[r.id]?.start === r.window.start ? warned[r.id].at : null;
    const now = r.reached;
    if (now != null && (prev == null || now > prev)) warnings.push({ ...r, threshold: now });
    if (now != null) next[r.id] = { start: r.window.start, at: now };
  }
  return { warnings, warned: next };
}

// A pending warning -> notify() fields.
export function warningText(w) {
  const over = w.threshold >= 100;
  return {
    title: `${w.name}: ${over ? "token budget used up" : `${w.threshold}% of token budget`}`,
    body: `${fmt(w.used)} / ${fmt(w.amount)} tokens ${w.period === "weekly" ? "this week" : "today"} (${Math.round(w.frac * 100)}%)`,
    level: over ? "error" : "warning",
  };
}

// A skin's bar (art.js `bar`): { l, r, full, empty, parts } where parts are the
// partial-cell glyphs from least to most filled ([] = whole cells only, rounded).
// The bar is only full at 100%: below it, at most width-1 whole cells.
// -> { l, fill, empty, r }, fill + empty exactly `width` one-cell glyphs.
export function barParts(frac, width, bar) {
  const f = Math.max(0, Number.isFinite(frac) ? frac : 0);
  const cells = Math.min(1, f) * width;
  let full, part = "";
  if (f >= 1) full = width;
  else if (bar.parts.length) {
    full = Math.floor(cells);
    const i = Math.floor((cells - full) * (bar.parts.length + 1)) - 1;
    if (i >= 0) part = bar.parts[i];
  } else full = Math.min(width - 1, Math.round(cells));
  const used = full + (part ? 1 : 0);
  return { l: bar.l, fill: bar.full.repeat(full) + part, empty: bar.empty.repeat(width - used), r: bar.r };
}

export const barText = (frac, width, bar) => { const p = barParts(frac, width, bar); return p.l + p.fill + p.empty + p.r; };

// ←→ in the budgets popup walk this ladder (0 = no budget).
export const LADDER = [0, 100e3, 250e3, 500e3, 1e6, 2e6, 5e6, 10e6, 20e6, 50e6, 100e6, 200e6, 500e6, 1e9, 2e9, 5e9];

export function stepAmount(amount, dir) {
  if (dir > 0) return LADDER.find((x) => x > amount) ?? LADDER.at(-1);
  return [...LADDER].reverse().find((x) => x < amount) ?? 0;
}

// Typed in the popup: "2.5m", "750k", "1b"; a bare number is millions. null if not a number.
export function parseAmount(text) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([kmb]?)\s*$/i.exec(String(text));
  if (!m) return null;
  return Math.round(Number(m[1]) * { k: 1e3, m: 1e6, b: 1e9, "": 1e6 }[m[2].toLowerCase()]);
}

// Days of logs a scan needs: today (and yesterday's late files), or the week.
const WEEK = 8, daysFor = (period) => (period === "weekly" ? WEEK : 2);
export const scanDays = (config) => daysFor(config.period === "weekly" || Object.values(config.spaces).some((s) => s.period === "weekly") ? "weekly" : "daily");

export const hasBudgets = (config) => config.amount > 0 || Object.values(config.spaces).some((s) => s.amount > 0);
