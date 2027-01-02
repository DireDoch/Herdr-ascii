// What the agents used, read from their local logs: one reading for the Usage panel and the
// token budgets, so the logs are read once for both. Also which spaces it is shared between.
//
// A reading: { at, days, partial, sum, budgets, codex } (digest.js). partial: some of it is
// missing (no Node here, and more logs than Herdr takes from a program), so what is counted is
// less than was used.
import { exec, home, appHome, spaces, panes } from "herdr";
import * as U from "./usagedata.js";
import { digest } from "./digest.js";

const MOST = 7.5 * 1024 * 1024; // Herdr keeps 8 MiB of a program's output

let last = null, busy = null; // the last reading; the one under way; both with the spaces they were for

// A reading of at least `days`, no older than `age` ms. Asked by two at once, read once.
export async function reading(days, age = 0) {
  const now = Date.now(), spaces = localSpaces(), key = JSON.stringify(spaces), fits = (r) => r && r.days >= days && r.key === key;
  if (fits(last) && now - last.at < age) return last;
  if (fits(busy) && now - busy.at < 60000) return busy.done;
  const mine = (busy = { days, key, at: now });
  mine.done = read(days, spaces).then((r) => (last = { ...r, key })).finally(() => { if (busy === mine) busy = null; });
  return mine.done;
}

async function read(days, spaces) {
  const at = Date.now();
  try {
    const r = await exec("node", [`${appHome()}/mods/ascii/usage/scan.mjs`, home(), String(days), JSON.stringify(spaces)], { timeout: 60000 });
    if (r.code === 0) return { at, days, partial: false, ...JSON.parse(r.stdout) };
  } catch { /* no Node: in here */ }
  // Fewer days until it fits.
  for (const d of [days, 7, 2].filter((d, i) => !i || d < days)) {
    const [claude, codex] = await Promise.all([grep(U.claudeCommand(home(), d)), grep(U.codexCommand(home(), d)).catch(() => "")]);
    const whole = claude.length < MOST && codex.length < MOST;
    if (whole || d <= 2) return { at, days: d, partial: !whole, ...digest({ claude: U.claudeRecords(claude), codex: U.codexSessions(codex), spaces }) };
  }
}

// find/grep exit 1 when nothing matched: the output is still the answer.
export async function grep([command, args]) {
  const r = await exec(command, args, { timeout: 30000 });
  return r.stdout ?? "";
}

// Spaces on this computer with the folders their sessions may run in. Those on another machine
// are left out: their logs aren't here.
export function localSpaces() {
  const ps = panes();
  return spaces().filter((sp) => !sp.machine).map((sp) => {
    const tabs = new Set(sp.tabs.map((x) => x.id));
    return { id: sp.id, name: sp.name, folders: [sp.folder, ...ps.filter((p) => tabs.has(p.tab)).map((p) => p.cwd)].filter(Boolean) };
  });
}
