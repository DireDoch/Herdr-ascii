// From every reply in the logs to what is shown of them: the totals Usage draws and the tokens
// the budgets count. Done once for each reading, outside Herdr when there is Node (scan.mjs):
// Herdr stops a view that takes too long to draw. Pure, node-tested.
import { summarize, sessionContext } from "./usagedata.js";
import { spaceUsage } from "./budgets.js";

// spaces: [{ id, name, folders }]. -> { sum, budgets, codex: { sessions, limits } }
export function digest({ claude, codex, spaces, now = Date.now() }) {
  const sum = summarize({ claude, codex, spaces, now });
  // The sessions that can still be open, each with what its context holds now.
  sum.bySession = sum.bySession.sort((a, b) => b.last - a.last).slice(0, 200).map((x) => ({ ...x, context: sessionContext(claude, x.key) }));
  return {
    sum, budgets: spaceUsage({ claude, codex, spaces, now }),
    codex: { sessions: codex.length, limits: codex.map((c) => c.limits).filter(Boolean).sort((a, b) => b.ts - a.ts)[0] ?? null },
  };
}
