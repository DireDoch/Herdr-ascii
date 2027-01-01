// Shared look for every ascii part: the current skin (characters), palette (colours),
// mode (dark/light/auto), the animations switch, and the pieces drawn from them:
// status markers, program icons, a space's icon strip, rules, buttons, the toggle.
// The tables live in art.js; ascii/PALETTES.md documents the roles.
import { div, svg, image, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { actionOf } from "./env/inks.js";
import { shared, setShared, run, theme, settings, openOverlay, closeOverlay, panes, appHome, readTextFile, writeTextFile } from "herdr";
import { SKINS, PALETTES, ICONS } from "./art.js";

export { SKINS, PALETTES, ICONS };

// ---- state (shared keys: ascii.skin, ascii.palette, ascii.mode, ascii.animations)

export function skin() {
  return SKINS.find((s) => s.id === shared("ascii.skin") && s.ready) ?? SKINS[0];
}

export function palette() {
  return PALETTES.find((p) => p.id === shared("ascii.palette")) ?? PALETTES[0];
}

// "dark" | "light" | "auto" (auto: the system's appearance).
export const mode = () => shared("ascii.mode") ?? "auto";

// Is the window showing a light theme right now?
export const isLight = () => settings()?.dark === false;

// false only when switched off in the picker; other mods (panels, games) read the same key.
export const animations = () => shared("ascii.animations") !== false;
export const setAnimations = (on) => setShared("ascii.animations", Boolean(on));

// How many times a skin or a theme was picked: cheap to watch, for who can't wait for its
// next beat.
export let picks = 0;
export function tellPicked() { picks++; }

export function applySkin(s) {
  if (!s.ready) return;
  setShared("ascii.skin", s.id);
  tellPicked();
}

// Both halves of the layout's theme get this palette; the mode picks which one shows.
export function applyPalette(p) {
  setShared("ascii.palette", p.id);
  run("app.theme", { name: p.dark });
  run("app.theme", { name: p.light });
}

// Change settings.json: edit(object), then written if that changed something. Nothing
// is written if the file isn't valid JSON.
export async function editSettings(edit) {
  const path = `${appHome()}/settings.json`;
  for (let tries = 0; tries < 2; tries++) {
    const text = await readTextFile(path);
    let obj;
    try { obj = text ? JSON.parse(text) : {}; } catch { return; }
    const was = JSON.stringify(obj);
    edit(obj);
    if (JSON.stringify(obj) === was) return;
    try { await writeTextFile(path, JSON.stringify(obj, null, 2) + "\n", text); return; } catch { /* changed under us: read again */ }
  }
}

// Dark/light is Herdr's `appearance` in settings.json (absent: the system's).
export const setAppearance = (m) => editSettings((s) => { if (m === "auto") delete s.appearance; else s.appearance = m; });

// The mode for Herdr ASCII's own palettes; other themes are dark or light by themselves.
export function setMode(m) {
  setShared("ascii.mode", m);
  return setAppearance(m);
}

// "tui.gothic.light.off": skin, palette, mode, animations; any part may be "" or left out.
// Delivered by `herdr-app do ascii.look.<spec>` (tests/shots.py uses it).
export function applyLook(spec) {
  const [sid, pid, m, anim] = String(spec).split(".");
  const s = SKINS.find((x) => x.id === sid), p = PALETTES.find((x) => x.id === pid);
  if (s) applySkin(s);
  if (p) applyPalette(p);
  if (m === "dark" || m === "light" || m === "auto") setMode(m);
  if (anim === "on" || anim === "off") setAnimations(anim === "on");
}

// ---- semantic roles: what each colour is for. Other mods: `rolesFor(theme())`.

export const PALETTE_ROLES = {
  action:    "made from the palette (actionOf): what can be pressed, and nothing else",
  bold:      "accent: the one loud colour (current item, buttons, toggle ON, focused frame)",
  onBold:    "accent_foreground: text/knob drawn on a bold fill",
  text:      "foreground: names, values, anything you read",
  secondary: "muted: unfocused names, counts, labels",
  dim:       "dim: rules, hints, idle markers, toggle OFF, disabled",
  line:      "border: frames and dividers",
  strong:    "input: a stronger line (fields, hover frames)",
  bg:        "background: terminals",
  chrome:    "chrome: sidebar, tab bar, status bar",
  surface:   "surface / popover / raised: cards and popups, lifted from chrome",
  selected:  "selected: the active row's fill",
  hover:     "hover: a row under the pointer",
  working:   "working: an agent busy (spinner, pulsing icon)",
  blocked:   "blocked: an agent needs you (blinking)",
  done:      "done: finished while you weren't looking (twinkle)",
  idle:      "idle: an agent waiting quietly",
  added:     "ansi2: git additions, success",
  removed:   "ansi1: git deletions, errors",
  modified:  "ansi3: git changes, warnings",
  info:      "ansi4: links, info, remote refs",
  special:   "ansi5: tags, merges",
  cyan:      "ansi6: paths, hashes",
  lanes:     "graph lanes in order: accent, ansi4, ansi5, ansi2, ansi3, ansi6, ansi1",
};

// What can be pressed, and nothing else. t.action: already made readable on something else.
export const action = (t = theme()) => t.action ?? actionOf(t);

export function rolesFor(t = theme()) {
  return {
    get action() { return action(t); }, // only when asked: scenes want the other roles of every theme at once
    bold: t.accent, onBold: t.accent_foreground, text: t.foreground, secondary: t.muted, dim: t.dim,
    line: t.border, strong: t.input, bg: t.background, chrome: t.chrome, surface: t.surface,
    popover: t.popover, raised: t.raised, selected: t.selected, hover: t.hover,
    working: t.working, blocked: t.blocked, done: t.done, idle: t.idle,
    added: t.ansi2, removed: t.ansi1, modified: t.ansi3, info: t.ansi4, special: t.ansi5, cyan: t.ansi6,
    lanes: [t.accent, t.ansi4, t.ansi5, t.ansi2, t.ansi3, t.ansi6, t.ansi1],
  };
}

// ---- small drawing helpers

// "#rrggbb" or "#rrggbbaa" -> "#rrggbb" + a
export const alpha = (c, a) => c.slice(0, 7) + a;

// A layer that fades from one colour to another over its parent (which is `relative`).
// angle 90: left to right, 180: top to bottom; from/to: "#rrggbbaa"; start: where the fade begins, 0-1.
export function fade(angle, from, to, start = 0) {
  const all = PathBuilder.fill().add_polygon([[0, 0], ["100%", 0], ["100%", "100%"], [0, "100%"]], true).build();
  return globalThis.window.paint_path(all, Background.linear_gradient(angle, Background.stop(from, start), Background.stop(to, 1))).absolute().inset_0();
}

// "Theme" -> "[ Theme ]" in the skin's brackets; tight: "[+]".
export const btn = (label, tight = false, s = skin()) => tight ? `${s.l}${label}${s.r}` : `${s.l} ${label} ${s.r}`;

// A line of `ch` that fills whatever width is left (clipped, never wraps).
export function fill(ch, color) {
  return div().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().text_color(color).child(ch.repeat(400));
}

// [|] working (spins), [!] blocked (pulses), [+] done, [ ] idle; no status: empty.
// Animations off: the first spinner frame, no pulse.
// t: other colours, where it lies over something else than the theme's ground.
export function marker(status, id, t = theme()) {
  if (!status) return div();
  const s = skin(), anim = animations();
  const m = (c) => `${s.ml}${c}${s.mr}`;
  const el = div().id(`mk-${id}`).flex_none().whitespace_nowrap();
  if (status === "working") {
    const w = el.text_color(t.working);
    return anim ? w.frames(s.spin.map(m), s.ms).child(m(s.spin[0])) : w.child(m(s.spin[0]));
  }
  if (status === "blocked") {
    const b = el.text_color(t.blocked).child(m(s.blocked));
    return anim ? b.loop("opacity", { from: 0.4, to: 1, period: 1000 }) : b;
  }
  if (status === "done") return el.text_color(t.done).child(m(s.done));
  return el.text_color(t.dim).child(m(s.idle));
}

// ---- program icons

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

// A switch: ON = accent track, knob right, "on" in accent; OFF = greyed (dim, faint
// track, knob left, "off" in dim). Reads the same way in dark and light palettes
// because accent/accent_foreground/dim are checked for contrast in each.
export function toggle(id, on, onClick) {
  const t = theme(), ink = action(t), round = skin().id === "tui";
  const track = h_flex().w(28).h(14).flex_none().p(2).border(1).items_center()
    .border_color(ink).bg(on ? ink : alpha(t.dim, "22"))
    .when(on, (el) => el.justify_end()).when(round, (el) => el.rounded(7))
    .child(div().w(8).h(8).bg(on ? t.background : ink).when(round, (el) => el.rounded(4)));
  return h_flex().id(id).flex_none().gap(6).items_center().cursor_pointer()
    .on_click(onClick)
    .child(track)
    .child(div().w(24).text_color(on ? t.foreground : t.muted).child(on ? "on" : "off"));
}

// ---- popups

// height: a share of the window, the theme list scrolls.
export const PICKER = { width: 600, height: 0.85, at: { x: 8, y: 52 } };

// The picker opens right under the sidebar's [ Theme ] button, never at the pointer.
// ponytail: fixed spot, assumes the sidebar stays on the left under the 46px brand block.
// Pressing again closes it, so popups never stack. The picker clears the id when it closes.
export function openPicker() {
  const open = shared("ascii.picker");
  if (open) { closeOverlay(open); setShared("ascii.picker", null); return; }
  setShared("ascii.picker", openOverlay({ mod: "ascii", kind: "popup", frame: "none", width: PICKER.width, height: PICKER.height, at: PICKER.at, props: { role: "picker" } }));
}

// "ctrl-shift-p" -> "^⇧P"
export function chord(keys) {
  const sym = { ctrl: "^", shift: "⇧", alt: "⌥", cmd: "⌘" };
  return keys.split("-").map((k) => sym[k] ?? k.toUpperCase()).join("");
}

// The popup box shared by the look picker (solid: it is dense) and the sort menu (see-through).
export function popupBox(t, solid = false) {
  return v_flex().size_full().p(10).gap(4).bg(alpha(t.popover, solid ? "ff" : "bf")).border(1).border_color(t.accent).text_size(13)
    .when(skin().id === "tui", (el) => el.rounded(8));
}
