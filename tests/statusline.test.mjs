// ascii/tools/statusline-usage.mjs, run the way Claude Code runs a statusLine:
// JSON on stdin, one line on stdout. HOME points at a temp folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, existsSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../ascii/tools/statusline-usage.mjs", import.meta.url));
const F = fileURLToPath(new URL("./fixtures/statusline/", import.meta.url));
const sl = (name, home, args = [], env = {}) => spawnSync("node", [SCRIPT, ...args], {
  input: readFileSync(F + name + ".json", "utf8"), encoding: "utf8",
  env: { PATH: process.env.PATH, HOME: home, COLUMNS: "120", ...env },
});
const cachePath = (home) => join(home, ".claude/herdr-usagebar/claude-limits-latest.json");

test("statusline: saves the real limits atomically and prints a status line", () => {
  const home = mkdtempSync(join(tmpdir(), "sl-"));
  const r = sl("max", home);
  assert.equal(r.status, 0, r.stderr);
  const cache = JSON.parse(readFileSync(cachePath(home), "utf8"));
  assert.equal(cache.fiveHour.usedPercentage, 23.5);
  assert.equal(cache.sevenDay.resetsAt, 1798000000);
  assert.equal(cache.source, "herdr-ascii statusline");
  assert.ok(Math.abs(cache.fetchedAtMs - Date.now()) < 60000);
  assert.deepEqual(readdirSync(join(home, ".claude/herdr-usagebar")), ["claude-limits-latest.json"], "no temp file left");
  assert.match(r.stdout, /^\[Opus\] ctx 8% \| 5h 24%/);
  assert.match(r.stdout, /\| 7d 41%/);
  assert.equal(r.stdout.trim().split("\n").length, 1);
});

test("statusline: no rate_limits (API key) leaves the cache alone, still prints", () => {
  const home = mkdtempSync(join(tmpdir(), "sl-"));
  mkdirSync(join(home, ".claude/herdr-usagebar"), { recursive: true });
  writeFileSync(cachePath(home), '{"fiveHour":{"usedPercentage":5,"resetsAt":1},"fetchedAtMs":1}');
  const r = sl("api", home);
  assert.equal(r.status, 0);
  assert.equal(readFileSync(cachePath(home), "utf8"), '{"fiveHour":{"usedPercentage":5,"resetsAt":1},"fetchedAtMs":1}');
  assert.match(r.stdout, /^\[Sonnet\]/);
  assert.doesNotMatch(r.stdout, /5h/);
});

test("statusline: chains to the person's own statusLine with the same stdin", () => {
  const home = mkdtempSync(join(tmpdir(), "sl-"));
  const viaArgs = sl("max", home, ["--", "sh", "-c", "printf 'mine:'; head -c 9"]);
  assert.equal(viaArgs.stdout, 'mine:{\n  "cwd"');
  assert.ok(existsSync(cachePath(home)), "cache still written");
  const viaEnv = sl("max", home, [], { HERDR_STATUSLINE_CHAIN: "printf chained" });
  assert.equal(viaEnv.stdout, "chained");
  const broken = sl("max", home, [], { HERDR_STATUSLINE_CHAIN: "exit 3" });
  assert.match(broken.stdout, /^\[Opus\]/, "falls back to its own line");
});
