// Reads the agents' logs outside Herdr, which keeps 8 MiB of a program's output and no more:
// a week of logs is often twice that. readings.js runs it.
//   node scan.mjs <home> <days> <spaces, JSON>   -> what digest.js makes of them, as JSON
// The same commands and the same parsing as without Node, one file of logs at a time.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { claudeCommand, codexCommand, claudeRecords, codexSessions } from "./usagedata.js";
import { digest } from "./digest.js";

const [home, days, spaces] = [process.argv[2], Number(process.argv[3]), JSON.parse(process.argv[4] ?? "[]")];

// grep writes one file after the other: each(text) gets the matches of one.
async function byFile([command, args], each) {
  const p = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
  const failed = new Promise((_ok, no) => p.on("error", no));
  const read = (async () => {
    let file = null, lines = [];
    for await (const line of createInterface({ input: p.stdout, crlfDelay: Infinity })) {
      const at = line.indexOf(':"'), name = line.slice(0, line.lastIndexOf(":", at - 1));
      if (name !== file) { if (lines.length) each(lines.join("\n")); file = name; lines = []; }
      lines.push(line);
    }
    if (lines.length) each(lines.join("\n"));
  })();
  await Promise.race([read, failed]);
}

const seen = new Set(), claude = [], codex = [];
await Promise.all([
  byFile(claudeCommand(home, days), (text) => { for (const r of claudeRecords(text, seen)) claude.push(r); }),
  byFile(codexCommand(home, days), (text) => { codex.push(...codexSessions(text)); }),
]);
claude.sort((a, b) => a.ts - b.ts);
process.stdout.write(JSON.stringify(digest({ claude, codex, spaces })));
