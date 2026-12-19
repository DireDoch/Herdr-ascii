// Space token budgets, the herdr side: one cheap scan at a time, threshold
// warnings, storage, and the bar the sidebar draws under each space.
// The logic is in budgets.js (tested under node); token counts come from
// usagedata.js, the same local-log reading the Usage panel uses.
//
// Shared keys (persisted by Herdr):
//   ascii.budgets         the config (budgets.js parseConfig): period, amount, thresholds, spaces
//   ascii.budgets.usage   the last scan: tokens per space for today and this week
//   ascii.budgets.warned  what was already announced this period (no repeat toasts)
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, home, spaces, panes, shared, setShared, notify, checking, window, theme, openOverlay, closeOverlay } from "herdr";
import { skin, animations, rolesFor } from "./skins.js";
import * as U from "./usagedata.js";
import * as B from "./budgets.js";

// Between two scans (whichever copy of the mod runs them): 2 minutes.
export const EVERY = 120000;
const LIMIT = 7.5 * 1024 * 1024;
let busy = false;
// tests/check-roles.sh fills these so `herdr-app check` draws real rows and bars.
export const DEMO = { spaces: null, usage: null, config: null };

export const config = () => B.parseConfig(DEMO.config ?? shared("ascii.budgets")).config;
export const saveConfig = (c) => setShared("ascii.budgets", B.parseConfig(c).config);
export const usage = () => DEMO.usage ?? shared("ascii.budgets.usage") ?? null;

// Spaces on this computer with the folders their sessions may run in (as usage.js
// builds them). Spaces on another machine are left out: their logs aren't here.
export function spaceList() {
  if (DEMO.spaces) return DEMO.spaces;
  const ps = panes();
  return spaces().filter((sp) => !sp.machine).map((sp) => {
    const tabs = new Set(sp.tabs.map((x) => x.id));
    return { id: sp.id, name: sp.name, folders: [sp.folder, ...ps.filter((p) => tabs.has(p.tab)).map((p) => p.cwd)].filter(Boolean) };
  });
}

export const rows = (now = Date.now()) => B.budgetRows(usage(), spaceList(), config(), now);

// find/grep exit 1 when nothing matched: the output is still the answer.
async function grep([command, args]) {
  const r = await exec(command, args, { timeout: 30000 });
  return r.stdout ?? "";
}

// Reads the logs (2 days, or 8 when a budget is weekly), stores the snapshot,
// posts any warning due. Skipped while one runs, under `herdr-app check`, when
// no budget is set, or when another copy scanned less than EVERY ago (unless forced).
export async function scan(force = false) {
  if (busy || checking()) return;
  const c = config(), prev = usage();
  if (!B.hasBudgets(c)) return;
  if (!force && prev && Date.now() - prev.at < EVERY - 5000) return;
  busy = true;
  try {
    const h = home(), days = B.scanDays(c);
    const claudeText = await grep(U.claudeCommand(h, days));
    const codexText = await grep(U.codexCommand(h, days)).catch(() => "");
    const list = spaceList();
    const snap = B.spaceUsage({ claude: U.claudeRecords(claudeText), codex: U.codexSessions(codexText), spaces: list });
    // exec keeps 8 MiB of output: past that the count is low, so say so.
    snap.partial = claudeText.length > LIMIT;
    setShared("ascii.budgets.usage", snap);
    warn(B.budgetRows(snap, list, c));
  } catch { /* logs unreadable this time: keep the last snapshot */ }
  finally { busy = false; }
}

function warn(list) {
  const was = shared("ascii.budgets.warned") ?? {};
  const r = B.pendingWarnings(list, was);
  for (const w of r.warnings) notify({ ...B.warningText(w), action: { name: "space.select", args: { id: w.id } } });
  if (JSON.stringify(r.warned) !== JSON.stringify(was)) setShared("ascii.budgets.warned", r.warned);
}

// The sidebar calls this from init: a first scan soon after start, then every EVERY
// while the window is on screen. Nothing under `herdr-app check`.
export function startBudgets(cx) {
  if (checking()) return;
  cx.timer.after(3000, () => scan());
  cx.timer.every(EVERY, () => { if (window()?.visible !== false) scan(); });
}

// ---- drawing

const COLOR = { ok: "done", near: "blocked", over: "removed" };
export const levelColor = (level, t = theme()) => rolesFor(t)[COLOR[level]];

// The bar alone, in the skin's glyphs: brackets and track dim, fill in the level's
// colour; over budget it blinks (still when animations are off).
export function budgetBar(row, cells, id) {
  const t = theme(), p = B.barParts(row.frac, cells, skin().bar), color = levelColor(row.level, t);
  const el = h_flex().id(`bbar-${id}`).flex_none().whitespace_nowrap().text_color(t.dim)
    .child(p.l).child(div().text_color(color).child(p.fill)).child(p.empty).child(p.r);
  return row.level === "over" && animations() ? el.loop("opacity", { from: 0.25, to: 1, period: 700, easing: "linear" }) : el;
}

// Under a space's icon strip: [####....] 62% 6.2M/10M day. Click: the budgets popup.
// null when the space has no budget or nothing was scanned yet. px: sidebar width.
export function budgetLine(space, px) {
  const row = rows().find((r) => r.id === space.id);
  if (!row) return null;
  const t = theme(), cells = Math.max(6, Math.min(16, Math.floor((px - 52 - 30 - 120) / 7.8)));
  return h_flex().id(`bud-${space.id}`).pl(30).gap(6).items_center().min_w(0).text_size(11)
    .on_click((_e, cx) => { cx.stop_propagation(); openBudgets(); })
    .child(budgetBar(row, cells, space.id))
    .child(div().flex_none().text_color(levelColor(row.level, t)).child(`${Math.round(row.frac * 100)}%`))
    .child(div().flex_1().min_w(0).truncate().text_color(t.dim)
      .child(`${U.fmt(row.used)}/${U.fmt(row.amount)} ${row.period === "weekly" ? "wk" : "day"}${usage()?.partial ? "+" : ""}`));
}

// ---- the popup (role "budgets"): toggles like the look picker, one at a time.

export const POPUP = { width: 420, height: 400, at: { x: 8, y: 80 } };

export function openBudgets() {
  const open = shared("ascii.budgetsPopup");
  if (open) { closeOverlay(open); setShared("ascii.budgetsPopup", null); return; }
  setShared("ascii.budgetsPopup", openOverlay({ mod: "ascii", kind: "popup", frame: "none", ...POPUP, props: { role: "budgets" } }));
}
