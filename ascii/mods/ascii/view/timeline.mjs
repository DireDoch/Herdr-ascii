// How long to film a moving SVG so that it loops well. Pure, node-tested.
const CAP = 12, HOLD = 1; // seconds

// An SVG clock value in seconds; null for an event ("click") or "indefinite".
export function clock(text) {
  if (!text) return 0;
  const t = text.trim(), parts = /^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(t);
  if (parts) return (Number(parts[1] ?? 0) * 60 + Number(parts[2])) * 60 + Number(parts[3]);
  const m = /^\+?(-?\d*\.?\d+)(h|min|ms|s)?$/.exec(t);
  return m ? Number(m[1]) * { h: 3600, min: 60, ms: 0.001, s: 1 }[m[2] ?? "s"] : null;
}

// moves: [{ delay, period, count }] in seconds. All endless: one shared loop, once every one
// has started. Otherwise from the start until the last one-shot ends, plus a pause.
export function timeline(moves) {
  const list = moves.filter((m) => m.period > 0.001 && m.count > 0);
  if (!list.length) return null;
  const once = list.filter((m) => m.count !== Infinity);
  if (once.length) return { start: 0, length: Math.min(CAP, Math.max(...once.map((m) => m.delay + m.period * m.count)) + HOLD) };
  const longest = Math.max(...list.map((m) => m.period));
  let length = longest;
  for (let k = 1; k * longest <= CAP; k++) {
    if (list.every((m) => { const n = (k * longest) / m.period; return Math.abs(n - Math.round(n)) < 0.02; })) { length = k * longest; break; }
  }
  return { start: Math.max(0, ...list.map((m) => m.delay)), length: Math.min(CAP, length) };
}
