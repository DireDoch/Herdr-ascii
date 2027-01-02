// Programs as icons: one of them, coloured and animated by its status, and a space's strip.
import { div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme, panes } from "herdr";
import { ICONS } from "../base/art.js";
import { skin, animations } from "./look.js";

// The icons table key for a program: shells by name (fish, zsh...), else Herdr's key.
// A mod pane has no program: "mod".
export function iconKey(prog) {
  if (!prog) return "mod";
  if (prog.shell) {
    const k = `shell:${String(prog.name ?? "").toLowerCase()}`;
    return ICONS[k] ? k : "shell";
  }
  return ICONS[prog.key] ? prog.key : null;
}

// The text glyph for a program in a glyph set ("ascii", "cp437", "rogue").
export function glyph(prog, set) {
  const k = iconKey(prog);
  if (k) return ICONS[k][set];
  const name = String(prog?.name || prog?.key || "?");
  if (set === "ascii") {
    const a = name.replace(/[^\x21-\x7e]/g, "") || "?";
    return prog?.agent ? `<${a[0].toUpperCase()}>` : a.slice(0, 2).toLowerCase();
  }
  if (set === "rogue") return name[0];
  return (prog?.agent ? ICONS.agent : ICONS.program)[set];
}

// What colour a status draws in. No status (a plain program): dim.
export function statusColor(status, t = theme()) {
  if (status === "working" || status === "blocked" || status === "done") return t[status];
  return status === "idle" ? t.muted : t.dim;
}

// The same glyph with its edges swapped for the skin's spark: {C} -> *C*.
function sparkle(g, s) {
  const sp = s.spark.length === 1 ? s.spark : s.spark[Math.floor(s.spark.length / 2)];
  return g.length >= 3 ? sp + g.slice(1, -1) + sp : g.length === 2 ? g[0] + sp : sp;
}

// One program icon, coloured and animated by status:
//   working: breathes (opacity 0.35..1, 1.2s)   blocked: blinks fast (0.15..1, 0.5s)
//   done: twinkles every ~2s ({C} -> *C*), or a check beside a picture
//   idle: muted, still                          no status (shell, editor): dim, still
// Text skins draw the skin's glyph; svg skins draw Herdr's icon (svg-mono: as a
// one-colour mask, so it takes the status colour too).
export function icon(prog, status, id, size = 13) {
  const s = skin(), t = theme(), anim = animations();
  const color = statusColor(status, t);
  const pictures = (s.icons === "svg" || s.icons === "svg-mono") && prog?.icon;
  let el = div().id(`ic-${id}`).flex_none().whitespace_nowrap();
  if (pictures) {
    const masked = prog.tint || s.icons === "svg-mono";
    el = el.flex().items_center().gap(1)
      .child(masked ? svg(prog.icon).size(size).flex_none().text_color(color) : image(prog.icon).w(size).h(size).flex_none());
    // A full-colour picture can't take the status colour: underline it instead.
    if (!masked && status && status !== "idle") el = el.border_b(2).border_color(color);
    if (status === "done") {
      const badge = div().flex_none().text_size(size * 0.75).text_color(t.done);
      el = el.child(anim ? badge.frames([...Array(8).fill(s.done.trim() || "+"), sparkle(s.done.trim() || "+", s)], 200).child(s.done.trim() || "+") : badge.child(s.done.trim() || "+"));
    }
  } else {
    const g = glyph(prog, s.glyphs);
    el = el.text_color(color);
    el = status === "done" && anim ? el.frames([...Array(10).fill(g), sparkle(g, s)], 180).child(g) : el.child(g);
  }
  if (!anim) return el;
  if (status === "working") return el.loop("opacity", { from: 0.35, to: 1, period: 1200 });
  if (status === "blocked") return el.loop("opacity", { from: 0.15, to: 1, period: 500, easing: "linear" });
  return el;
}

// A space's windows: panes grouped by tab, in tab order then pane order.
export function spaceWindows(space, ps = panes()) {
  return (space.tabs ?? []).slice().sort((a, b) => a.index - b.index).map((tab) => ps.filter((p) => p.tab === tab.id));
}

// About how many icons fit in `px` of sidebar for this skin.
export function iconRoom(px, s = skin()) {
  const each = s.icons === "svg" || s.icons === "svg-mono" ? 18 : s.glyphs === "ascii" ? 27 : 12;
  return Math.max(2, Math.floor(px / each));
}

// The space's icons in window order, tabs separated by the skin's `sep`; past `max`
// the rest become "+N". Empty div when the space has no panes.
export function iconStrip(space, max, ps = panes()) {
  const s = skin(), t = theme();
  const groups = spaceWindows(space, ps).filter((g) => g.length);
  const total = groups.reduce((n, g) => n + g.length, 0);
  if (!total) return div();
  const room = total > max ? Math.max(1, max - 1) : max;
  const kids = [];
  let shown = 0;
  for (const g of groups) {
    if (shown >= room) break;
    if (kids.length) kids.push(div().flex_none().text_color(t.border).child(s.sep));
    for (const p of g) {
      if (shown >= room) break;
      kids.push(icon(p.terminal ? p.program : null, p.status, `${space.id}-${p.pane}`));
      shown++;
    }
  }
  if (total > shown) kids.push(div().flex_none().text_color(t.dim).child(`+${total - shown}`));
  return h_flex().id(`strip-${space.id}`).min_w(0).overflow_hidden().gap(4).items_center().children(kids);
}
