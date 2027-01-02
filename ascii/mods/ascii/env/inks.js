// The big panels' colours over the scene: the theme's own, moved only as far as it takes to be
// read on its frames (4.5:1, light themes too). Pure, node-tested.
import { apart, fromHsv, lab, luminance, mix, readable, toHsv } from "../themecolors.js";

// How opaque the frames are. GLASS: over the scenery.
// THICK: the detail's, which can lie over the scene's subject, as bright as a text.
export const GLASS = 0.5, THICK = 0.73;
export const SCENERY = 0.5; // the brightest of the scenery, from the background (0) to the text (1)
// How much shows, in percent, of the scenery (`v`) and of the panels over it (`V`). Each key goes
// through the named ones. Scenery: a veil of ground over it, so text only gets easier to read; at
// 0 nothing is drawn and nothing moves. Panels: less than full is the person's choice to read less.
export const LEVELS = [["full", 100], ["soft", 60], ["faint", 30], ["hidden", 0]];
// What was saved -> a percentage. Names: as #24 saved them.
// At that much of the panels or less, the scene is what one looks at.
export const ALONE = 30;
export function visibilityOf(saved) {
  const n = LEVELS.find(([name]) => name === saved)?.[1] ?? saved;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(Math.max(0, Math.min(100, n))) : 100;
}
export const nextVisibility = (n) => LEVELS.find(([, at]) => at < n)?.[1] ?? 100;
export const levelName = (n) => { const name = LEVELS.find(([, at]) => at === n)?.[0]; return name ?? `${n}%`; };
const see = (color, k) => color + Math.round(k * 255).toString(16).padStart(2, "0"); // k: how opaque
export const veilOf = (ground, n) => see(ground, 1 - n / 100);
// A colour with alpha, as it looks over `bg`.
const over = (c, bg) => (c.length > 7 ? mix(bg, c.slice(0, 7), parseInt(c.slice(7, 9), 16) / 255) : c);
const LANES = ["accent", "ansi5", "ansi3", "ansi2", "ansi4", "ansi1", "ansi6", "ansi13", "ansi11", "ansi12"];

// What text may lie on, and the theme's colours made readable on all of it.
function grounds(t) {
  const frame = t.background.slice(0, 7), selected = over(t.selected, frame);
  // Frames let a little of the scene through: text is checked against the most that can show.
  const most = Math.max((1 - GLASS) * SCENERY, 1 - THICK) + 0.005; // rounding
  const all = [frame, selected, mix(frame, over(t.foreground, frame), most), mix(frame, over(t.accent, frame), most)];
  return { frame, selected, all, text: (c, min = 4.5) => readable(over(c, frame), all, min) };
}

// What can be pressed has a colour of its own, the same everywhere in a theme: one of its bright
// ones that it writes nothing else with, cyan first. Where none can be told apart or read, the
// colour furthest from all the others, as vivid and as bright as the theme's own, or it would
// jar. Not red: that is an alarm.
const BRIGHT = ["ansi14", "ansi13", "ansi10", "ansi12", "ansi11"], TOLD = 15, SAME = 18, VIVID = 25; // distances of colours: apart enough to be told, still the same once readable, no grey
const HUES = ["ansi1", "ansi2", "ansi3", "ansi4", "ansi5", "ansi6"], USED = ["foreground", "muted", "accent", "working", "blocked", "done", ...HUES];
const made = new Map(); // it takes a few milliseconds in Herdr's engine
export function actionOf(t) {
  const key = ["background", "chrome", "popover", "surface", "selected", "dim", ...USED, ...BRIGHT].map((k) => t[k]).join();
  if (made.has(key)) return made.get(key);
  const { frame, all, text } = grounds(t), light = luminance(frame) > 0.4;
  const used = [...USED.flatMap((k) => [over(t[k], frame), text(t[k])]), over(t.dim, frame)].filter((c, i, list) => list.indexOf(c) === i).map(lab);
  const on = [...all, ...["chrome", "popover", "surface"].map((k) => over(t[k], frame))].sort((a, b) => (luminance(b) - luminance(a)) * (light ? -1 : 1)).slice(0, 1); // the hardest one
  const nearest = (c) => { const seen = lab(c); return used.reduce((n, u) => Math.min(n, apart(seen, u)), Infinity); };
  const its = BRIGHT.map((k) => t[k] && over(t[k], frame)).filter((c) => c && Math.hypot(...lab(c).slice(1)) >= VIVID).map((c) => [c, readable(c, on, 4.5)]).find(([c, x]) => apart(lab(c), lab(x)) <= SAME && nearest(x) >= TOLD)?.[1];
  if (its) { made.set(key, its); return its; }
  const own = HUES.map((k) => toHsv(over(t[k], frame))), mean = (k) => own.reduce((n, c) => n + c[k], 0) / own.length;
  const s = Math.max(light ? 0.55 : 0.38, Math.min(light ? 0.8 : 0.58, mean("s"))), v = light ? Math.max(0.5, Math.min(0.72, mean("v"))) : Math.max(0.85, mean("v"));
  let best = null, far = -1;
  for (let h = 24; h < 342; h += 12) {
    const c = readable(fromHsv({ h, s, v }), on, 4.5), d = nearest(c);
    if (d > far) { far = d; best = c; }
  }
  if (made.size > 200) made.clear(); // a custom theme being edited
  made.set(key, best);
  return best;
}

export function inks(t) {
  const { frame, selected, text } = grounds(t), ground = over(t.chrome, frame), hover = over(t.hover, frame);
  const veil = (k) => see(frame, k);
  return {
    ground, frame, glass: veil(GLASS), thick: veil(THICK), selected, hover, line: over(t.border, frame), focus: over(t.accent, frame),
    text: text(t.foreground), strong: text(t.foreground), muted: text(t.muted), accent: text(t.accent), action: actionOf(t),
    good: text(t.ansi2), bad: text(t.ansi1), warn: text(t.ansi3),
    branch: text(t.ansi4), remote: text(t.ansi6), tag: text(t.ansi3), stash: text(t.ansi5), merge: text(t.ansi5), commit: text(t.foreground),
    conflict: text(t.ansi1), staged: text(t.done), unstaged: text(t.blocked), untracked: text(t.muted), working: text(t.working),
    lanes: LANES.map((n) => text(t[n], 3)),
  };
}
