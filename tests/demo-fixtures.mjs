// Prints demo.js for tests/check-roles.sh: the fixtures, already parsed, and
// two demo() methods that load them into the panels while `herdr-app check` runs.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as R from "../ascii/mods/ascii/git/read.js";
import { createGraph } from "../ascii/mods/ascii/git/graph.js";
import { repo } from "./git-repo.mjs";
import * as U from "../ascii/mods/ascii/usage/usagedata.js";
import { digest } from "../ascii/mods/ascii/usage/digest.js";

const F = fileURLToPath(new URL("./fixtures/", import.meta.url));
const read = (n) => readFileSync(F + n, "utf8");
const run = ([c, a]) => { try { return execFileSync(c, a, { encoding: "utf8" }); } catch (e) { return e.stdout ?? ""; } };
const H = F + "home";
// A real little repository: a merge, tags, a stash, and one file in each state.
const undo = [], r = repo({ after: (f) => undo.push(f) });
r.write("src/login.js", "export const login = 1;\n"); r.write("old name.txt", "same\ntext\nhere\n"); r.git("add", "."); r.git("commit", "-qm", "Initial commit");
r.git("tag", "v0.1"); r.git("switch", "-qc", "feature/login");
r.write("src/login.js", "export const login = 2;\n\tif (true) {}\n"); r.git("commit", "-qam", "Login form\n\nA longer explanation of what changes and why it is needed here.");
r.git("switch", "-q", "main"); r.write("docs.md", "# Docs\n"); r.git("add", "."); r.git("commit", "-qm", "Docs");
r.git("merge", "-q", "--no-ff", "-m", "Merge feature/login", "feature/login"); r.git("tag", "v1.0"); r.git("update-ref", "refs/remotes/origin/main", "HEAD");
r.write("docs.md", "# Docs, stashed\n"); r.git("stash", "-q");
r.git("mv", "old name.txt", "new name.txt"); r.write("docs.md", "# Docs, edited\nmore\n"); r.write("notes.txt", "to do\n");
const ask = (args, parse) => parse(r.run(args).stdout);
const commits = ask(R.historyArgs(), R.parseHistory), status = ask(R.statusArgs(), R.parseStatus), merge = commits.find((c) => c.refs.tags.includes("v1.0"));
const file = { path: "docs.md" };
const git = {
  repo: {
    root: "/work/app", cwd: "/work/app", loaded: true, error: null, ended: true, all: true, version: 1, commits, graph: createGraph().append(commits), lanes: 3,
    status, stats: { staged: ask(R.changesArgs({ staged: true }), R.parseNumstat), unstaged: ask(R.changesArgs({ staged: false }), R.parseNumstat) },
    states: R.repoStates(status, [{ kind: "rebase", step: 2, total: 5 }, { kind: "bisect" }]), head: ask(R.messageArgs("HEAD"), R.parseMessage),
    refs: ask(R.refListArgs(), R.parseRefList), stashes: ask(R.stashArgs(), R.parseStashes),
  },
  detail: { message: ask(R.messageArgs(merge.hash), R.parseMessage), files: ask(R.filesArgs(merge.hash, merge.parents[0]), R.parseFiles) },
  merge: merge.hash, diff: ask(R.changeDiffArgs("unstaged", file), R.parseDiff),
};
undo.forEach((f) => f());
const codex = U.codexSessions(run(U.codexCommand(H, 100000)));
const usage = {
  days: 30, at: Date.now(), partial: false, ...digest({ claude: U.claudeRecords(run(U.claudeCommand(H, 100000))), codex, spaces: [{ id: "s1", name: "app", folders: ["/work/app"] }] }),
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
export function demoGit(mode, box, expanded) {
  const { repo, detail, merge, diff } = JSON.parse(JSON.stringify(GIT)), key = (c, p) => c.hash + ":" + (c.parents[p] ?? "");
  Object.assign(this.s.repo = { ...this.s.repo, ...repo }, { detailKey: key, indexOf: (h) => repo.commits.findIndex((c) => c.hash === h) });
  this.mode = () => mode; this.settle();
  const at = this.now();
  if (mode === "tree") { at.index = repo.commits.findIndex((c) => c.hash === merge) + 1; at.sel = merge; at.detail = { key: key(repo.commits[at.index - 1], 0), data: detail }; }
  else { at.index = this.changeRows().findIndex((r) => r.key === "unstaged:docs.md"); at.sel = "unstaged:docs.md"; }
  at.diff = { key: "demo", data: diff }; at.expanded = expanded; this.box = box;
}
export function demoUsage() { this.data = JSON.parse(JSON.stringify(USAGE)); this.known = [{ key: "gemini", name: "Gemini", icon: "icons/gemini.svg", tint: true, installed: true }]; }`);
