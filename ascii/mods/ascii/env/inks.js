// The big panels' colours over the scene: the theme's own, moved only as far as it takes to be
// read on its frames (4.5:1, light themes too). Pure, node-tested.
import { mix, readable } from "../themecolors.js";

// How opaque the frames are. GLASS: over the scenery.
// THICK: the detail's, which can lie over the scene's subject, as bright as a text.
export const GLASS = 0.5, THICK = 0.73;
export const SCENERY = 0.5; // the brightest of the scenery, from the background (0) to the text (1)
// How much of the scenery shows, in percent: a veil of ground over it, so text only gets easier
// to read. At 0 nothing is drawn and nothing moves. `v` goes through the named ones.
export const LEVELS = [["full", 100], ["soft", 60], ["faint", 30], ["hidden", 0]];
// What was saved -> a percentage. Names: as #24 saved them.
export function visibilityOf(saved) {
  const n = LEVELS.find(([name]) => name === saved)?.[1] ?? saved;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(Math.max(0, Math.min(100, n))) : 100;
}
export const nextVisibility = (n) => LEVELS.find(([, at]) => at < n)?.[1] ?? 100;
export const levelName = (n) => { const name = LEVELS.find(([, at]) => at === n)?.[0]; return name ? (n % 100 ? `${name} ${n}%` : name) : `${n}%`; };
const see = (color, k) => color + Math.round(k * 255).toString(16).padStart(2, "0"); // k: how opaque
export const veilOf = (ground, n) => see(ground, 1 - n / 100);
// A colour with alpha, as it looks over `bg`.
const over = (c, bg) => (c.length > 7 ? mix(bg, c.slice(0, 7), parseInt(c.slice(7, 9), 16) / 255) : c);
const LANES = ["accent", "ansi5", "ansi3", "ansi2", "ansi4", "ansi1", "ansi6", "ansi13", "ansi11", "ansi12"];

export function inks(t) {
  const frame = t.background.slice(0, 7), ground = over(t.chrome, frame);
  const selected = over(t.selected, frame), hover = over(t.hover, frame);
  // Frames let a little of the scene through: text is checked against the most that can show.
  const most = Math.max((1 - GLASS) * SCENERY, 1 - THICK) + 0.005; // rounding
  const behind = [mix(frame, over(t.foreground, frame), most), mix(frame, over(t.accent, frame), most)];
  const veil = (k) => see(frame, k);
  const text = (c) => readable(over(c, frame), [frame, selected, ...behind], 4.5);
  return {
    ground, frame, glass: veil(GLASS), thick: veil(THICK), selected, hover, line: over(t.border, frame), focus: over(t.accent, frame),
    text: text(t.foreground), strong: text(t.foreground), muted: text(t.muted), accent: text(t.accent),
    good: text(t.ansi2), bad: text(t.ansi1), warn: text(t.ansi3),
    branch: text(t.ansi4), remote: text(t.ansi6), tag: text(t.ansi3), stash: text(t.ansi5), merge: text(t.ansi5), commit: text(t.foreground),
    conflict: text(t.ansi1), staged: text(t.done), unstaged: text(t.blocked), untracked: text(t.muted), working: text(t.working),
    lanes: LANES.map((n) => readable(over(t[n], frame), [frame, selected, ...behind], 3)),
  };
}
