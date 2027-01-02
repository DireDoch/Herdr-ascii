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
import { shared, setShared, notify, checking, window, theme } from "herdr";
import { skin, animations } from "../ui/look.js";
import { rolesFor } from "../ui/draw.js";
import * as U from "./usagedata.js";
import * as B from "./budgets.js";
import { togglePopup } from "../ui/panels.js";
import { reading, localSpaces } from "./readings.js";

// Between two scans (whichever copy of the mod runs them): 2 minutes.
export const EVERY = 120000;
let busy = false, again = false;
// tests/check-roles.sh fills these so `herdr-app check` draws real rows and bars.
export const DEMO = { spaces: null, usage: null, config: null };

export const config = () => B.parseConfig(DEMO.config ?? shared("ascii.budgets")).config;
export const saveConfig = (c) => setShared("ascii.budgets", B.parseConfig(c).config);
export const usage = () => DEMO.usage ?? shared("ascii.budgets.usage") ?? null;

export const spaceList = () => DEMO.spaces ?? localSpaces();

export const rows = (now = Date.now()) => B.budgetRows(usage(), spaceList(), config(), now);

// Takes a reading of the logs (2 days, or 8 when a budget is weekly), stores the snapshot, posts
// any warning due. Not under `herdr-app check`, nor when no budget is set, nor when another copy
// did less than EVERY ago. force: the budgets changed; while one runs, another follows.
export async function scan(force = false) {
  if (checking()) return;
  if (busy) { again ||= force; return; }
  const prev = usage(), need = B.scanDays(config());
  if (!B.hasBudgets(config())) return;
  if (!force && prev && (prev.days ?? need) >= need && Date.now() - prev.at < EVERY - 5000) return;
  busy = true;
  try {
    do {
      again = false;
      const r = await reading(B.scanDays(config()), EVERY - 5000), list = spaceList(), c = config();
      const snap = { ...r.budgets, days: r.days, partial: r.partial };
      setShared("ascii.budgets.usage", snap);
      warn(B.budgetRows(snap, list, c));
    } while (again);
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
    .on_click((_e, cx) => { cx.stop_propagation(); togglePopup("budgets"); })
    .child(budgetBar(row, cells, space.id))
    .child(div().flex_none().text_color(levelColor(row.level, t)).child(`${Math.round(row.frac * 100)}%`))
    .child(div().flex_1().min_w(0).truncate().text_color(t.dim)
      .child(`${U.fmt(row.used)}/${U.fmt(row.amount)} ${row.period === "weekly" ? "wk" : "day"}${usage()?.partial ? "+" : ""}`));
}
