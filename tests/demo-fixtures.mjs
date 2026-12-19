// Prints demo.js for tests/check-roles.sh: the fixtures, already parsed, and
// two demo() methods that load them into the panels while `herdr-app check` runs.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as G from "../ascii/mods/ascii/gitdata.js";
import * as U from "../ascii/mods/ascii/usagedata.js";

const F = fileURLToPath(new URL("./fixtures/", import.meta.url));
const read = (n) => readFileSync(F + n, "utf8");
const run = ([c, a]) => { try { return execFileSync(c, a, { encoding: "utf8" }); } catch (e) { return e.stdout ?? ""; } };
const H = F + "home";
// The remotes fixture: branch tips and pushes for the minimap; total > loaded
// so the overview draws unexplored history and the [more] button.
const rows = G.parseGraph(read("git-log-remotes.txt"), ["origin"]);
const git = {
  rows, commits: rows.map((r, i) => (r.commit ? i : -1)).filter((i) => i >= 0),
  detail: G.parseShow(read("git-show-merge.txt")), status: G.parseStatus(read("git-status.z")), root: "/work/app", total: 40, at: 2,
  stats: { staged: G.parseNumstat(read("git-numstat-staged.z")), unstaged: G.parseNumstat(read("git-numstat-unstaged.z")) },
};
const codex = U.codexSessions(run(U.codexCommand(H, 100000)));
const usage = {
  days: 30, at: Date.now(), claude: U.claudeRecords(run(U.claudeCommand(H, 100000))), codex, codexLimits: codex[0].limits,
  live: U.claudeLive(run(U.claudeSessionsCommand(H))), plan: U.claudePlan(run(U.claudePlanCommand(H))),
  claudeLimits: U.claudeLimits(readFileSync(U.claudeLimitsPath(H), "utf8")),
};
// Render the "real" path (fresh statusLine reading, a gateway spend limit) unless
// DEMO_LIMITS=stale; the fixture's own reading is the stale / estimate path.
if (process.env.DEMO_LIMITS !== "stale") {
  const now = Date.now();
  usage.claudeLimits = U.claudeLimits(JSON.stringify(U.statusLineLimits({ rate_limits: {
    five_hour: { used_percentage: 42, resets_at: Math.floor(now / 1000) + 8040 },
    seven_day: { used_percentage: 12.5, resets_at: Math.floor(now / 1000) + 400000 },
    spend_limit: { used_percentage: 62.8, resets_at: Math.floor(now / 1000) + 900000, used_usd: 314.12, limit_usd: 500, period: "monthly" },
  } }, now - 180000)));
}
console.log(`const GIT = ${JSON.stringify(git)};
const USAGE = ${JSON.stringify(usage)};
export function demoGit() { Object.assign(this, JSON.parse(JSON.stringify(GIT))); }
export function demoUsage() { this.data = JSON.parse(JSON.stringify(USAGE)); this.known = [{ key: "gemini", name: "Gemini", icon: "icons/gemini.svg", tint: true, installed: true }]; }`);
