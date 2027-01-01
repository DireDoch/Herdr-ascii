// The Git environment's colours: the theme's own, moved only as far as it takes to be
// read on its frames (4.5:1, light themes too). Pure, node-tested.
import { mix, readable } from "../themecolors.js";

// How much of the scene shows, by name. glass: how opaque a frame is over the scenery.
// thick: the detail's, which can lie over the scene's subject, as bright as a text.
export const SHOWS = { bold: { glass: 0.34, thick: 0.68 }, clear: { glass: 0.5, thick: 0.73 }, soft: { glass: 0.82, thick: 0.92 } };
export const SCENERY = 0.5; // the brightest of the scenery, from the background (0) to the text (1)
// A colour with alpha, as it looks over `bg`.
const over = (c, bg) => (c.length > 7 ? mix(bg, c.slice(0, 7), parseInt(c.slice(7, 9), 16) / 255) : c);
const LANES = ["accent", "ansi5", "ansi3", "ansi2", "ansi4", "ansi1", "ansi6", "ansi13", "ansi11", "ansi12"];

export function inks(t, shows = "clear") {
  const { glass, thick } = SHOWS[shows] ?? SHOWS.clear;
  const frame = t.background.slice(0, 7), ground = over(t.chrome, frame);
  const selected = over(t.selected, frame), hover = over(t.hover, frame);
  // Frames let a little of the scene through: text is checked against the most that can show.
  const most = Math.max((1 - glass) * SCENERY, 1 - thick) + 0.005; // rounding
  const behind = [mix(frame, over(t.foreground, frame), most), mix(frame, over(t.accent, frame), most)];
  const veil = (k) => frame + Math.round(k * 255).toString(16).padStart(2, "0");
  const text = (c) => readable(over(c, frame), [frame, selected, ...behind], 4.5);
  return {
    ground, frame, glass: veil(glass), thick: veil(thick), selected, hover, line: over(t.border, frame), focus: over(t.accent, frame),
    text: text(t.foreground), strong: text(t.foreground), muted: text(t.muted), accent: text(t.accent),
    good: text(t.ansi2), bad: text(t.ansi1), warn: text(t.ansi3),
    branch: text(t.ansi4), remote: text(t.ansi6), tag: text(t.ansi3), stash: text(t.ansi5), merge: text(t.ansi5), commit: text(t.foreground),
    conflict: text(t.ansi1), staged: text(t.done), unstaged: text(t.blocked), untracked: text(t.muted),
    lanes: LANES.map((n) => readable(over(t[n], frame), [frame, selected, ...behind], 3)),
  };
}
