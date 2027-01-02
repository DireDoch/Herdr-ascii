// Pure parsing for the Usage panel: no herdr imports, so tests/ can run it
// under node. Agents keep their own logs under the home folder; we read only
// those files, locally, and only the few fields below (never message text).
//
// Sources:
//   Claude Code  ~/.claude/projects/**/*.jsonl   per-reply `message.usage`
//                ~/.claude/sessions/<pid>.json   live sessions: id, cwd, name, status
//                ~/.claude.json                  plan (organizationType, rate-limit tier)
//                ~/.claude/herdr-usagebar/claude-limits-latest.json  5h/7d % (only if a
//                statusLine writes it, as herdr-agent-usage's does)
//   Codex        ~/.codex/sessions/**/rollout-*.jsonl  token_count events: totals + rate_limits
//
// Large logs are never loaded whole: `grep -o` pulls out just the fields, with
// file and line number, and we group the matches back into records.

import { costOf } from "./prices.js";

export const DAY = 86400000;

// find <dir> -name <glob> -mtime -<days> -exec grep -HnoE <pattern> {} +
export function findGrep(dir, glob, days, pattern) {
  return ["find", [dir, "-name", glob, "-type", "f", "-mtime", `-${days}`, "-exec", "grep", "-HnoE", pattern, "{}", "+"]];
}

const CLAUDE_PATTERN = [
  '"(model|requestId|timestamp|cwd|sessionId)":"[^"]*"',
  '"id":"msg_[^"]*"',
  '"type":"assistant"',
  '"(input_tokens|output_tokens|cache_creation_input_tokens|cache_read_input_tokens|ephemeral_5m_input_tokens|ephemeral_1h_input_tokens)":[0-9]+',
  '"(speed|inference_geo)":"[^"]*"',
  '"isSidechain":(true|false)',
  '"usage":\\{',
].join("|");
export const claudeCommand = (home, days = 30) => findGrep(`${home}/.claude/projects`, "*.jsonl", days, CLAUDE_PATTERN);

const CODEX_PATTERN = [
  '"(timestamp|cwd|model|plan_type|type)":"[^"]*"',
  '"(total_token_usage|last_token_usage|primary|secondary)":\\{[^}]*\\}',
].join("|");
export const codexCommand = (home, days = 30) => findGrep(`${home}/.codex/sessions`, "*.jsonl", days, CODEX_PATTERN);

export const claudeSessionsCommand = (home) => ["find", [`${home}/.claude/sessions`, "-maxdepth", "1", "-name", "*.json", "-exec", "grep", "-HoE", '"(sessionId|cwd|name|status|kind)":"[^"]*"|"startedAt":[0-9]+', "{}", "+"]];
// Plan only: never the e-mail or ids in that file.
export const claudePlanCommand = (home) => ["grep", ["-oE", '"(organizationType|organizationRateLimitTier|billingType|subscriptionType)": *"[^"]*"', `${home}/.claude.json`]];
export const claudeLimitsPath = (home) => `${home}/.claude/herdr-usagebar/claude-limits-latest.json`;

// grep -Hno output, "path:12:"key":"v"" per match -> Map("path:12" -> matches in
// line order). Without -n the key is the path alone. Matches start with '"'.
export function groupMatches(text) {
  const groups = new Map();
  for (const line of text.split("\n")) {
    const q = line.indexOf(':"');
    if (q < 0) continue;
    const head = line.slice(0, q);
    if (!groups.has(head)) groups.set(head, []);
    groups.get(head).push(line.slice(q + 1));
  }
  return groups;
}

// "\"key\":value" -> [key, value] with strings unquoted and numbers parsed.
function kv(m) {
  const i = m.indexOf('":');
  const key = m.slice(1, i), raw = m.slice(i + 2).trimStart();
  if (raw.startsWith('"')) return [key, raw.slice(1, -1)];
  if (raw === "true" || raw === "false") return [key, raw === "true"];
  if (raw.startsWith("{")) { try { return [key, JSON.parse(raw)]; } catch { return [key, null]; } }
  return [key, Number(raw)];
}

const fileOf = (head) => head.replace(/:\d+$/, "");

// Claude: one record per API reply, de-duplicated (Claude Code writes the same
// reply once per content block, with the same message id and request id).
// Field order on a line: message.model, message.id (before the content), the
// usage keys (first ones after "usage":{), then the top-level timestamp, cwd,
// sessionId (the last ones on the line, after any tool input). speed and
// inference_geo count only inside usage (a tool input may carry the same keys).
// seen: the replies already counted, when the logs come in several texts.
export function claudeRecords(text, seen = new Set()) {
  const out = [];
  for (const [head, matches] of groupMatches(text)) {
    const first = {}, last = {}, usage = {}, extra = {};
    let inUsage = false, assistant = false;
    for (const m of matches) {
      if (m === '"usage":{') { if (!("input_tokens" in usage)) inUsage = true; continue; }
      const [k, v] = kv(m);
      if (k === "type" && v === "assistant") assistant = true;
      if (/_tokens$/.test(k)) { if (inUsage && !(k in usage)) usage[k] = v; continue; }
      if (k === "speed" || k === "inference_geo") { if (inUsage && !(k in extra)) extra[k] = v; continue; }
      if (!(k in first)) first[k] = v;
      last[k] = v;
    }
    if (!assistant || !("input_tokens" in usage) && !("output_tokens" in usage)) continue;
    const key = `${first.id ?? head}:${last.requestId ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const ts = Date.parse(last.timestamp ?? "");
    out.push({
      agent: "claude", file: fileOf(head), model: first.model ?? "unknown", ts: Number.isFinite(ts) ? ts : 0,
      cwd: last.cwd ?? null, session: last.sessionId ?? null, sidechain: first.isSidechain === true,
      input: usage.input_tokens ?? 0, output: usage.output_tokens ?? 0,
      cacheWrite: usage.cache_creation_input_tokens ?? 0, cacheRead: usage.cache_read_input_tokens ?? 0,
      // For prices.js: the 5m/1h split, fast mode, US-only inference, when logged.
      ...("ephemeral_1h_input_tokens" in usage ? { cacheWrite1h: usage.ephemeral_1h_input_tokens, cacheWrite5m: usage.ephemeral_5m_input_tokens ?? 0 } : {}),
      ...(extra.speed ? { speed: extra.speed } : {}), ...(extra.inference_geo ? { geo: extra.inference_geo } : {}),
    });
  }
  return out.sort((a, b) => a.ts - b.ts);
}

// Codex: per rollout file, its cwd (session_meta), model, the last cumulative
// total_token_usage, and every rate_limits snapshot it saw.
export function codexSessions(text) {
  const files = new Map();
  for (const [head, matches] of groupMatches(text)) {
    const file = fileOf(head);
    const s = files.get(file) ?? { agent: "codex", file, cwd: null, model: null, total: null, last: null, ts: 0, limits: null };
    files.set(file, s);
    let ts = 0, primary = null, secondary = null, plan = null;
    for (const m of matches) {
      const [k, v] = kv(m);
      if (k === "timestamp" && !ts) ts = Date.parse(v) || 0;
      else if (k === "cwd" && !s.cwd) s.cwd = v;
      else if (k === "model") s.model = v;
      else if (k === "total_token_usage" && v) { s.total = v; s.ts = Math.max(s.ts, ts); }
      else if (k === "last_token_usage" && v) s.last = v;
      else if (k === "primary") primary = v;
      else if (k === "secondary") secondary = v;
      else if (k === "plan_type") plan = v;
    }
    if (primary || secondary) {
      if (!s.limits || ts >= s.limits.ts) s.limits = { ts, plan, windows: [limitWindow("primary", primary, ts), limitWindow("secondary", secondary, ts)].filter(Boolean) };
    }
  }
  return [...files.values()];
}

// Codex reports resets as resets_at (epoch s) or resets_in_seconds (from the line's time).
function limitWindow(id, w, ts) {
  if (!w || typeof w.used_percent !== "number") return null;
  const minutes = w.window_minutes ?? null;
  const resetsAt = w.resets_at ? w.resets_at * 1000 : w.resets_in_seconds != null && ts ? ts + w.resets_in_seconds * 1000 : null;
  return { id, label: windowLabel(minutes) ?? id, used: w.used_percent, minutes, resetsAt };
}

export function windowLabel(minutes) {
  if (!minutes) return null;
  if (minutes % 10080 === 0) return `${minutes / 10080 * 7}d`;
  if (minutes % 1440 === 0) return `${minutes / 1440}d`;
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes}m`;
}

const epochMs = (t) => (t ? (t > 1e12 ? t : t * 1000) : null);

// The usagebar statusLine cache: { fiveHour: {usedPercentage, resetsAt, windowMinutes},
// sevenDay, spendLimit?: {usedPercentage, resetsAt, usedUsd?, limitUsd?, period?},
// fetchedAtMs, source? }. resetsAt in epoch seconds (ms accepted).
export function claudeLimits(json) {
  if (!json) return null;
  let d;
  try { d = JSON.parse(json); } catch { return null; }
  const win = (w, label, minutes) => w && typeof w.usedPercentage === "number"
    ? { id: label, label, used: w.usedPercentage, minutes, resetsAt: epochMs(w.resetsAt) } : null;
  const windows = [win(d.fiveHour, "5h", 300), win(d.sevenDay, "7d", 10080)].filter(Boolean);
  const sp = d.spendLimit && typeof d.spendLimit.usedPercentage === "number" ? d.spendLimit : null;
  const spend = sp ? { used: sp.usedPercentage, resetsAt: epochMs(sp.resetsAt), usedUsd: sp.usedUsd ?? null, limitUsd: sp.limitUsd ?? null, period: sp.period ?? null } : null;
  return windows.length || spend ? { ts: d.fetchedAtMs ?? 0, windows, ...(spend ? { spend } : {}) } : null;
}

// What a Claude Code statusLine gets on stdin (code.claude.com/docs/en/statusline:
// rate_limits.five_hour / seven_day {used_percentage, resets_at (epoch s)}, and
// behind a gateway spend_limit {used_percentage, resets_at, used_usd?, limit_usd?,
// period?}) -> the cache above, or null when it carries no window (API-key
// sessions, or before the session's first reply). `prev`, the cache on disk,
// fills a window this input lacks until that window's reset passes.
export const STATUSLINE_SOURCE = "herdr-ascii statusline";
export function statusLineLimits(input, now = Date.now(), prev = null) {
  let d = input;
  if (typeof input === "string") { try { d = JSON.parse(input); } catch { return null; } }
  const rl = d?.rate_limits;
  if (!rl || typeof rl !== "object") return null;
  const num = (v) => typeof v === "number" && Number.isFinite(v);
  const win = (w, minutes) => w && num(w.used_percentage) ? { usedPercentage: w.used_percentage, resetsAt: num(w.resets_at) ? w.resets_at : null, windowMinutes: minutes } : null;
  const live = (w) => w && num(w.usedPercentage) && w.resetsAt && epochMs(w.resetsAt) > now ? w : null;
  const out = {};
  const five = win(rl.five_hour, 300) ?? live(prev?.fiveHour);
  const seven = win(rl.seven_day, 10080) ?? live(prev?.sevenDay);
  if (five) out.fiveHour = five;
  if (seven) out.sevenDay = seven;
  const sp = rl.spend_limit;
  if (sp && num(sp.used_percentage)) {
    out.spendLimit = { usedPercentage: sp.used_percentage, resetsAt: num(sp.resets_at) ? sp.resets_at : null };
    // used_usd / limit_usd / period come on their own schedule: keep the last ones.
    const last = live(prev?.spendLimit) ?? {};
    for (const [k, src] of [["usedUsd", "used_usd"], ["limitUsd", "limit_usd"], ["period", "period"]]) {
      const v = sp[src] ?? last[k];
      if (v != null) out.spendLimit[k] = v;
    }
  } else if (live(prev?.spendLimit)) out.spendLimit = prev.spendLimit;
  // Only a reading that carries a window counts as fresh.
  if (!win(rl.five_hour) && !win(rl.seven_day) && !(sp && num(sp.used_percentage))) return null;
  return { ...out, fetchedAtMs: now, source: STATUSLINE_SOURCE };
}

// A statusLine reading older than this is "stale": Claude Code only runs the
// statusLine on its own events, and other clients (claude.ai) use the same limits.
export const LIMITS_FRESH_MS = 30 * 60000;

// Real 5h/7d figures (claudeLimits) or the estimate (activeBlock): which one the
// panel leads with. -> { source: "real" | "estimate", state: "fresh" | "stale" |
// "absent", age (ms) | null, windows (not yet reset; last known when stale),
// resetSince (labels whose reset passed since the reading), spend, estimate (the
// block, only when source is "estimate") }.
export function limitsView({ limits, block = null, now = Date.now(), freshMs = LIMITS_FRESH_MS }) {
  if (!limits) return { source: "estimate", state: "absent", age: null, windows: [], resetSince: [], spend: null, estimate: block };
  const age = Math.max(0, now - (limits.ts ?? 0));
  const running = (w) => !w.resetsAt || w.resetsAt > now;
  const windows = limits.windows.filter(running);
  const resetSince = limits.windows.filter((w) => !running(w)).map((w) => w.label);
  const spend = limits.spend && running(limits.spend) ? limits.spend : null;
  const fresh = age <= freshMs && (windows.length > 0 || spend != null);
  return { source: fresh ? "real" : "estimate", state: age <= freshMs ? "fresh" : "stale", age, windows, resetSince, spend, estimate: fresh ? null : block };
}

export function claudePlan(text) {
  const out = {};
  for (const line of text.split("\n")) if (line) { const [k, v] = kv(line); out[k] = v; }
  const type = out.subscriptionType ?? out.organizationType ?? null;
  return type || out.organizationRateLimitTier ? { plan: type ? type.replace(/^claude_/, "").replace(/_/g, " ") : null, tier: out.organizationRateLimitTier ?? null, billing: out.billingType ?? null } : null;
}

// Live Claude sessions: one ~/.claude/sessions/<pid>.json each.
export function claudeLive(text) {
  const out = [];
  for (const [, matches] of groupMatches(text)) {
    const s = {};
    for (const m of matches) { const [k, v] = kv(m); if (!(k in s)) s[k] = v; }
    if (s.sessionId) out.push({ session: s.sessionId, cwd: s.cwd ?? null, name: s.name ?? null, status: s.status ?? null, startedAt: s.startedAt ?? 0 });
  }
  return out.sort((a, b) => b.startedAt - a.startedAt);
}

export const tokensOf = (r) => r.input + r.output + r.cacheWrite + r.cacheRead;

// usd: API-equivalent estimate at list price (prices.js), never a bill.
// unpriced: tokens of models the price table doesn't know (not in usd).
export function emptyTotals() { return { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, total: 0, replies: 0, usd: 0, unpriced: 0 }; }
export function add(t, r) {
  t.input += r.input; t.output += r.output; t.cacheWrite += r.cacheWrite; t.cacheRead += r.cacheRead;
  t.total += tokensOf(r); t.replies += r.replies ?? 1;
  const c = costOf(r);
  if (c.known) t.usd += c.usd; else t.unpriced += tokensOf(r);
  return t;
}

// Claude's usage resets in 5-hour blocks that start at the hour of the first
// message after the previous block ended (as ccusage estimates it).
export function blocks(records) {
  const out = [];
  let cur = null;
  for (const r of records) {
    if (!r.ts) continue;
    if (!cur || r.ts >= cur.end) {
      const start = Math.floor(r.ts / 3600000) * 3600000;
      cur = { start, end: start + 5 * 3600000, totals: emptyTotals() };
      out.push(cur);
    }
    add(cur.totals, r);
  }
  return out;
}

// The block holding `now` (null when the last activity is older than 5h), and
// an estimate of how full it is: its tokens against the person's busiest
// block in the logs. Claude doesn't write its real limit locally, so this is
// "compared with your own peak", never a quota.
export function activeBlock(records, now = Date.now()) {
  const all = blocks(records);
  const last = all[all.length - 1];
  if (!last || now >= last.end) return null;
  const peak = Math.max(...all.map((b) => b.totals.total));
  return { ...last, peak, ofPeak: peak ? last.totals.total / peak : 0, blocks: all.length };
}

// The space a session belongs to: one of its folders holds the session's cwd,
// or the session ran in a parent of one (a repo root above a pane's subfolder).
// Closest folder wins.
export function spaceFor(cwd, spaces) {
  if (!cwd) return null;
  let best = null, score = -1;
  for (const s of spaces) for (const f of s.folders) {
    if (!f) continue;
    const inside = cwd === f || cwd.startsWith(f.endsWith("/") ? f : f + "/");
    const above = f.startsWith(cwd + "/");
    const sc = inside ? f.length : above ? cwd.length - 0.5 : -1;
    if (sc > score) { score = sc; best = s; }
  }
  return best;
}

// Claude records plus one pseudo-record per Codex session (its totals are cumulative).
export function allRecords({ claude = [], codex = [] }) {
  const codexRecords = codex.filter((s) => s.total).map((s) => ({
    agent: "codex", ts: s.ts, cwd: s.cwd, session: s.file, model: s.model ?? "codex",
    input: Math.max(0, (s.total.input_tokens ?? 0) - (s.total.cached_input_tokens ?? 0)),
    output: (s.total.output_tokens ?? 0), cacheWrite: 0, cacheRead: s.total.cached_input_tokens ?? 0,
  }));
  return [...claude, ...codexRecords];
}

// Records -> [{ key, totals }] by keyOf(record) (null skips), most tokens first.
export function groupTotals(list, keyOf) {
  const m = new Map();
  for (const r of list) { const k = keyOf(r); if (k == null) continue; if (!m.has(k)) m.set(k, emptyTotals()); add(m.get(k), r); }
  return [...m.entries()].map(([key, totals]) => ({ key, totals })).sort((a, b) => b.totals.total - a.totals.total);
}

// Per space, tokens and estimated USD of every agent since `since` (ms epoch):
// [{ key: space id | "other", space: {id, name, folders} | null, totals }].
export function spaceTotals({ claude = [], codex = [], spaces = [], since = 0, now = Date.now() }) {
  const list = allRecords({ claude, codex }).filter((r) => r.ts >= since && r.ts <= now);
  return groupTotals(list, (r) => spaceFor(r.cwd, spaces)?.id ?? "other")
    .map((x) => ({ ...x, space: spaces.find((s) => s.id === x.key) ?? null }));
}

// Everything the panel draws, from records of every agent.
// spaces: [{ id, name, folders: [...] }] (folders: its panes' cwds and git roots).
export function summarize({ claude = [], codex = [], spaces = [], now = Date.now() }) {
  const since = (ms) => (r) => r.ts >= now - ms;
  const sum = (list) => list.reduce(add, emptyTotals());
  const all = allRecords({ claude, codex });
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const by = groupTotals;
  const week = all.filter(since(7 * DAY)), last = new Map();
  for (const r of all) last.set(r.session, Math.max(last.get(r.session) ?? 0, r.ts));
  return {
    today: sum(all.filter((r) => r.ts >= today.getTime())),
    week: sum(week),
    month: sum(all.filter(since(30 * DAY))),
    block: activeBlock(claude, now),
    byAgent: by(week, (r) => r.agent),
    byModel: by(week, (r) => r.model),
    bySpace: spaceTotals({ claude, codex, spaces, since: now - 7 * DAY, now: Infinity }),
    bySession: by(all, (r) => r.session).map((x) => ({ ...x, last: last.get(x.key) })),
    days: dailyTotals(all, now, 14),
  };
}

// A Claude session's context now: the last reply's prompt size (input + cache).
export function sessionContext(records, session) {
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i];
    if (r.session === session && !r.sidechain) return { tokens: r.input + r.cacheRead + r.cacheWrite, model: r.model, ts: r.ts };
  }
  return null;
}

// Live Claude sessions -> the Herdr agents running them, by folder. Several
// agents in one folder are paired in start order; `exact` says it was unambiguous.
export function matchSessions(agents, live) {
  const out = new Map();
  const byCwd = new Map();
  for (const s of live) { if (!byCwd.has(s.cwd)) byCwd.set(s.cwd, []); byCwd.get(s.cwd).push(s); }
  const agentsByCwd = new Map();
  for (const a of agents) { if (!agentsByCwd.has(a.cwd)) agentsByCwd.set(a.cwd, []); agentsByCwd.get(a.cwd).push(a); }
  for (const [cwd, list] of agentsByCwd) {
    const sessions = (byCwd.get(cwd) ?? []).slice().sort((a, b) => a.startedAt - b.startedAt);
    list.forEach((a, i) => { if (sessions[i]) out.set(a.address, { ...sessions[i], exact: list.length === 1 && sessions.length === 1 }); });
  }
  return out;
}

// Tokens per day for the last `n` days, oldest first (for a sparkline).
export function dailyTotals(records, now, n) {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const first = start.getTime() - (n - 1) * DAY;
  const days = Array.from({ length: n }, () => 0);
  for (const r of records) {
    const i = Math.floor((r.ts - first) / DAY);
    if (i >= 0 && i < n) days[i] += tokensOf(r);
  }
  return days;
}

// 1234 -> "1.2k", 3400000 -> "3.4M"
export function fmt(n) {
  if (n < 1000) return String(n);
  for (const [d, u] of [[1e9, "B"], [1e6, "M"], [1e3, "k"]]) if (n >= d) return `${(n / d).toFixed(n >= d * 100 ? 0 : 1).replace(/\.0$/, "")}${u}`;
  return String(n);
}

// "until" in ms -> "2h 14m"
export function until(ms, now = Date.now()) {
  const m = Math.max(0, Math.round((ms - now) / 60000));
  if (m >= 1440) return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}m`;
}

// How long ago `ms` was: "3m", "2h 5m".
export const ago = (ms, now = Date.now()) => until(now + (now - ms), now);

// Values -> one row of block characters (ASCII skin: " .:-=+*#%@").
export function spark(values, ramp = " .:-=+*#%@") {
  const max = Math.max(0, ...values);
  return values.map((v) => (max ? ramp[Math.min(ramp.length - 1, Math.ceil((v / max) * (ramp.length - 1)))] : ramp[0])).join("");
}
