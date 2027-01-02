// What every part is drawn with: the colours by what they are for, rules, buttons, status
// markers, the toggle, the popup box.
import { div, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme } from "herdr";
import { actionOf } from "../base/inks.js";
import { skin, animations } from "./look.js";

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
