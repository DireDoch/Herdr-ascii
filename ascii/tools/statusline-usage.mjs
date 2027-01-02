#!/usr/bin/env node
// Optional Claude Code statusLine for herdr-ascii's Usage panel.
//
// Claude Code gives a statusLine its real subscription limits on stdin
// (`rate_limits.five_hour` / `seven_day`: used_percentage, resets_at; see
// https://code.claude.com/docs/en/statusline). Nothing else writes them to
// disk, so this script saves them to the file the panel reads:
//   ~/.claude/herdr-usagebar/claude-limits-latest.json
// then prints a status line. Local only: no network, nothing but that file written.
//
// Enable (add it yourself to ~/.claude/settings.json; path = this repo):
//   "statusLine": { "type": "command", "command": "node /path/to/herdr-ascii/ascii/tools/statusline-usage.mjs" }
// Keep your own status line: chain to it, it gets the same stdin and its
// output is printed instead of ours:
//   node .../statusline-usage.mjs -- ~/.claude/statusline.sh
//   or HERDR_STATUSLINE_CHAIN="~/.claude/statusline.sh" in the environment.
import { readFileSync, writeFileSync, renameSync, mkdirSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname } from "node:path";
import { homedir } from "node:os";
import { claudeLimitsPath, statusLineLimits, until } from "../mods/ascii/usage/usagedata.js";

const CHAIN_TIMEOUT = 5000;

function readJson(path) {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
}

// Write next to the target, then rename: the panel never reads half a file,
// and two Claude sessions writing at once each leave a whole one.
function writeAtomic(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmp, text, { mode: 0o600 });
    renameSync(tmp, path);
  } catch (e) {
    try { unlinkSync(tmp); } catch {}
    throw e;
  }
}

// [Opus] ctx 8% | 5h 24% (2h 14m) | 7d 41%
export function statusText(d, limits, now = Date.now()) {
  const parts = [`[${d?.model?.display_name ?? d?.model?.id ?? "Claude"}]`];
  const ctx = d?.context_window?.used_percentage;
  parts[0] += typeof ctx === "number" ? ` ctx ${Math.round(ctx)}%` : "";
  const win = (label, w) => {
    if (!w) return;
    const at = w.resetsAt ? (w.resetsAt > 1e12 ? w.resetsAt : w.resetsAt * 1000) : 0;
    parts.push(`${label} ${Math.round(w.usedPercentage)}%${at > now ? ` (${until(at, now)})` : ""}`);
  };
  if (limits) { win("5h", limits.fiveHour); win("7d", limits.sevenDay); win("spend", limits.spendLimit); }
  return parts.join(" | ");
}

function chainCommand(argv, env) {
  const i = argv.indexOf("--");
  if (i >= 0 && argv.length > i + 1) return { cmd: argv[i + 1], args: argv.slice(i + 2), shell: false };
  if (env.HERDR_STATUSLINE_CHAIN) return { cmd: env.HERDR_STATUSLINE_CHAIN, args: [], shell: true };
  return null;
}

function main() {
  let input = "";
  try { input = readFileSync(0, "utf8"); } catch {}
  let d = null;
  try { d = JSON.parse(input); } catch {}
  const path = claudeLimitsPath(process.env.HOME || homedir());
  const now = Date.now();
  let limits = null;
  try {
    limits = statusLineLimits(d, now, readJson(path));
    if (limits) writeAtomic(path, JSON.stringify(limits) + "\n");
  } catch {
    // A status line must never fail because the cache can't be written.
  }
  const chain = chainCommand(process.argv.slice(2), process.env);
  if (chain) {
    const r = spawnSync(chain.cmd, chain.args, { input, encoding: "utf8", shell: chain.shell, timeout: CHAIN_TIMEOUT });
    if (r.status === 0 && r.stdout) { process.stdout.write(r.stdout); return; }
  }
  process.stdout.write(statusText(d, limits) + "\n");
}

main();
