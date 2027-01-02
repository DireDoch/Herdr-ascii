// Mini-game records: pure data, no Herdr imports (node tests import this file).
// Stored as JSON in <appHome>/data/ascii/games.json:
//   { version: 1, games: { reaction: { best, plays, history: [{ at, score }] }, ... } }
// `best` is the record; `history` keeps the last HISTORY plays, newest last.

export const HISTORY = 50;

// better: "lower" (times) or "higher" (levels, points).
export const GAMES = {
  reaction: { name: "Reaction Time", unit: "ms", better: "lower" },
  sequence: { name: "Sequence Memory", unit: "lvl", better: "higher" },
};

export function emptyStore() {
  return { version: 1, games: {} };
}

// Any text (missing file, junk, an older shape) becomes a valid store.
export function parseStore(text) {
  let raw;
  try { raw = JSON.parse(text ?? ""); } catch { return emptyStore(); }
  const store = emptyStore();
  const games = raw && typeof raw === "object" && raw.games && typeof raw.games === "object" ? raw.games : {};
  for (const [id, g] of Object.entries(games)) {
    if (!g || typeof g !== "object") continue;
    const history = Array.isArray(g.history)
      ? g.history.filter((h) => h && Number.isFinite(h.score) && Number.isFinite(h.at)).slice(-HISTORY)
      : [];
    store.games[id] = {
      best: Number.isFinite(g.best) ? g.best : null,
      plays: Number.isFinite(g.plays) ? g.plays : history.length,
      history,
    };
  }
  return store;
}

export function serializeStore(store) {
  return JSON.stringify(store, null, 2) + "\n";
}

export function isBetter(game, score, best) {
  if (best == null) return true;
  return (GAMES[game]?.better ?? "higher") === "lower" ? score < best : score > best;
}

// Adds one play. Returns a new store (the old one is untouched) and whether it
// beat the previous record. The first play of a game sets the record but is not
// celebrated: there was nothing to beat.
export function addScore(store, game, score, at = Date.now()) {
  const prev = store.games[game] ?? { best: null, plays: 0, history: [] };
  const beaten = isBetter(game, score, prev.best);
  const next = {
    best: beaten ? score : prev.best,
    plays: prev.plays + 1,
    history: [...prev.history, { at, score }].slice(-HISTORY),
  };
  return {
    store: { ...store, games: { ...store.games, [game]: next } },
    record: beaten && prev.best != null,
    previous: prev.best,
  };
}

// Mean of the last n scores, rounded; null with no plays.
export function recentAverage(store, game, n = 5) {
  const h = store.games[game]?.history ?? [];
  if (!h.length) return null;
  const last = h.slice(-n);
  return Math.round(last.reduce((s, x) => s + x.score, 0) / last.length);
}

// Two writers (two Herdr windows) can race: keep the better best, the larger
// play count, and the union of both histories by time.
export function mergeStores(a, b) {
  const out = emptyStore();
  for (const id of new Set([...Object.keys(a.games), ...Object.keys(b.games)])) {
    const x = a.games[id], y = b.games[id];
    if (!x || !y) { out.games[id] = x ?? y; continue; }
    const seen = new Set();
    const history = [...x.history, ...y.history]
      .filter((h) => { const k = `${h.at}:${h.score}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((p, q) => p.at - q.at)
      .slice(-HISTORY);
    const best = y.best == null ? x.best : isBetter(id, y.best, x.best) ? y.best : x.best;
    out.games[id] = { best, plays: Math.max(x.plays, y.plays), history };
  }
  return out;
}
