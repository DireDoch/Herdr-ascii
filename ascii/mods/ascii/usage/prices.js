// API list prices for an *estimate* of what local token counts would cost on
// the Claude API. Pure data + math: no herdr imports, node-testable.
//
// Not a bill. Pro / Max / Ultra subscriptions are not billed per token, and
// even API accounts see the real figure only in the Console. Nothing here is
// "billed": the panel labels every dollar as "est. (API list price)".
//
// Update: copy the table from the sources below, change asOf, run node --test tests/.
// USD per million tokens (MTok).

export const PRICES = {
  asOf: "2026-12-18",
  currency: "USD",
  unit: "MTok",
  sources: [
    "https://platform.claude.com/docs/en/about-claude/pricing",
    "https://platform.claude.com/docs/en/about-claude/models/overview",
  ],
  // input: base input · w5m / w1h: cache writes · read: cache hits and refreshes · output.
  // over: prices for a request whose prompt (input + cache read + cache write)
  //   is over `tokens` (Haiku 5.5 only, per request).
  // fast: fast-mode input / output; cache multipliers apply on top (1.25x / 2x / read ratio).
  models: {
    "claude-fable-5-2": { input: 8, w5m: 10, w1h: 16, read: 0.2, output: 40, fast: { input: 16, output: 80 } },
    "claude-mythos-5-2": { input: 8, w5m: 10, w1h: 16, read: 0.2, output: 40, fast: { input: 16, output: 80 } },
    "claude-fable-5-1": { input: 10, w5m: 12.5, w1h: 20, read: 0.25, output: 50 },
    "claude-mythos-5-1": { input: 10, w5m: 12.5, w1h: 20, read: 0.25, output: 50 },
    "claude-fable-5": { input: 10, w5m: 12.5, w1h: 20, read: 1, output: 50 },
    "claude-mythos-5": { input: 10, w5m: 12.5, w1h: 20, read: 1, output: 50 },
    "claude-opus-5-5": { input: 4, w5m: 5, w1h: 8, read: 0.2, output: 20, fast: { input: 8, output: 40 } },
    "claude-opus-5": { input: 5, w5m: 6.25, w1h: 10, read: 0.5, output: 25, fast: { input: 10, output: 50 } },
    "claude-opus-4-8": { input: 5, w5m: 6.25, w1h: 10, read: 0.5, output: 25 },
    "claude-opus-4-7": { input: 5, w5m: 6.25, w1h: 10, read: 0.5, output: 25 },
    "claude-opus-4-6": { input: 5, w5m: 6.25, w1h: 10, read: 0.5, output: 25 },
    "claude-opus-4-5": { input: 5, w5m: 6.25, w1h: 10, read: 0.5, output: 25 },
    "claude-opus-4-1": { input: 15, w5m: 18.75, w1h: 30, read: 1.5, output: 75 },
    "claude-opus-4": { input: 15, w5m: 18.75, w1h: 30, read: 1.5, output: 75 },
    "claude-sonnet-5-5": { input: 2, w5m: 2.5, w1h: 4, read: 0.1, output: 10 },
    "claude-sonnet-5": { input: 2, w5m: 2.5, w1h: 4, read: 0.2, output: 10 },
    "claude-sonnet-4-6": { input: 3, w5m: 3.75, w1h: 6, read: 0.3, output: 15 },
    "claude-sonnet-4-5": { input: 3, w5m: 3.75, w1h: 6, read: 0.3, output: 15 },
    "claude-sonnet-4": { input: 3, w5m: 3.75, w1h: 6, read: 0.3, output: 15 },
    "claude-haiku-5-5": { input: 0.1, w5m: 0.125, w1h: 0.2, read: 0.01, output: 0.5,
      over: { tokens: 100000, input: 0.5, w5m: 0.625, w1h: 1, read: 0.05, output: 2.5 } },
    "claude-haiku-4-5": { input: 1, w5m: 1.25, w1h: 2, read: 0.1, output: 5 },
  },
  // US-only inference (`inference_geo: "us"`, Claude 4.6 and later): 1.1x on every category.
  usGeo: 1.1,
};

// Any spelling a log may carry -> the table's key, or null.
// "us.anthropic.claude-sonnet-4-5-20250929-v1:0" -> "claude-sonnet-4-5"
// "claude-opus-4-1@20250805" -> "claude-opus-4-1", "claude-opus-4-6[1m]" -> "claude-opus-4-6"
export function normalizeModel(id) {
  if (!id || typeof id !== "string") return null;
  let m = id.trim().toLowerCase();
  m = m.replace(/\[[^\]]*\]$/, "");            // [1m] context suffix
  m = m.replace(/^(?:[a-z]{2,6}\.)?anthropic\./, ""); // Bedrock: anthropic., us.anthropic., global.anthropic.
  m = m.replace(/-v\d+(?::\d+)?$/, "");        // Bedrock -v1:0
  m = m.replace(/@.*$/, "");                   // Vertex @20250805 / @latest
  m = m.replace(/-\d{8}$/, "");                // dated snapshot
  return m || null;
}

export const priceFor = (model) => PRICES.models[normalizeModel(model)] ?? null;

// One reply's API-equivalent cost in USD. r: { model, input, output, cacheWrite,
// cacheRead, cacheWrite5m?, cacheWrite1h?, speed?, geo? } (tokens, as logged).
// Writes without a 5m/1h split are priced as 5m writes (the cheaper one).
// -> { usd, known }: known false (and usd 0) when the model isn't in the table.
export function costOf(r) {
  const p = priceFor(r.model);
  if (!p) return { usd: 0, known: false };
  const prompt = r.input + r.cacheRead + r.cacheWrite;
  let t = p.over && prompt > p.over.tokens ? p.over : p;
  if (r.speed === "fast" && p.fast) {
    // Fast mode: new base prices, the cache multipliers on top.
    const k = p.fast.input / p.input;
    t = { input: p.fast.input, output: p.fast.output, w5m: p.w5m * k, w1h: p.w1h * k, read: p.read * k };
  }
  const w1h = r.cacheWrite1h ?? 0;
  const w5m = r.cacheWrite1h != null ? Math.max(0, r.cacheWrite - w1h) : r.cacheWrite;
  const micro = r.input * t.input + r.output * t.output + w5m * t.w5m + w1h * t.w1h + r.cacheRead * t.read;
  return { usd: (micro / 1e6) * (r.geo === "us" ? PRICES.usGeo : 1), known: true };
}

// 0.004 -> "<$0.01", 12.345 -> "$12.35", 1234.5 -> "$1,235"
export function fmtUsd(n) {
  if (!n) return "$0";
  if (n < 0.01) return "<$0.01";
  if (n < 100) return `$${n.toFixed(2)}`;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

const SUBSCRIPTIONS = /^(pro|max|ultra|team|enterprise)\b/;

// The line the panel puts next to every dollar figure. plan: claudePlan()'s
// { plan, billing } or null. No local file holds a billed amount, so nothing
// here ever says "billed" about a figure.
export function costNote(plan) {
  const head = `est. (API list price, ${PRICES.asOf})`;
  const sub = plan && ((plan.billing ?? "").includes("subscription") || SUBSCRIPTIONS.test(plan.plan ?? ""));
  return sub
    ? `${head}: your ${plan.plan ?? "Claude"} plan is a subscription: not billed per token`
    : `${head}: not a bill; your actual charges are in the Claude Console`;
}
