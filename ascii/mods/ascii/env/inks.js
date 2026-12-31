// The Git environment's colours: the theme's own, moved only as far as it takes to be
// read on its frames (4.5:1, light themes too). Pure, node-tested.
import { mix, readable } from "../themecolors.js";

// A colour with alpha, as it looks over `bg`.
const over = (c, bg) => (c.length > 7 ? mix(bg, c.slice(0, 7), parseInt(c.slice(7, 9), 16) / 255) : c);
const LANES = ["accent", "ansi5", "ansi3", "ansi2", "ansi4", "ansi1", "ansi6", "ansi13", "ansi11", "ansi12"];

export function inks(t) {
  const frame = t.background.slice(0, 7), ground = over(t.chrome, frame);
  const selected = over(t.selected, frame), hover = over(t.hover, frame);
  const text = (c) => readable(over(c, frame), [frame, selected], 4.5);
  return {
    ground, frame, selected, hover, line: over(t.border, frame), focus: over(t.accent, frame),
    text: text(t.foreground), strong: text(t.foreground), muted: text(t.muted), accent: text(t.accent),
    good: text(t.ansi2), bad: text(t.ansi1), warn: text(t.ansi3),
    branch: text(t.ansi4), remote: text(t.ansi6), tag: text(t.ansi3), stash: text(t.ansi5), merge: text(t.ansi5), commit: text(t.foreground),
    conflict: text(t.ansi1), staged: text(t.done), unstaged: text(t.blocked), untracked: text(t.muted),
    // Under the frames there is only the ground.
    onGround: readable(over(t.muted, frame), [ground], 4.5),
    lanes: LANES.map((n) => readable(over(t[n], frame), [frame, selected], 3)),
  };
}
