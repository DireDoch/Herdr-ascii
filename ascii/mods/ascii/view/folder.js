// The folder list: what `find` prints -> entries, and which rows show. Pure, node-tested.
import { kindOf } from "./formats.js";

export const listCommand = (folder) => ["find", ["-L", folder, "-mindepth", "1", "-maxdepth", "1", "-printf", "%y %s %T@ %f\\0"]];

// img2 before img10, whatever the case. By hand: Herdr's JavaScript has no Intl.
const chunks = (name) => name.toLowerCase().match(/\d+|\D+/g);
function order(a, b) {
  const x = chunks(a), y = chunks(b);
  for (let i = 0; i < x.length && i < y.length; i++) {
    if (x[i] === y[i]) continue;
    const n = Number(x[i]) - Number(y[i]); // NaN unless both are numbers
    return n || (x[i] < y[i] ? -1 : 1);
  }
  return x.length - y.length;
}

// asked: a hidden file someone asked for by name; the others stay out.
export function parseListing(raw, asked = null) {
  return raw.split("\0").flatMap((line) => {
    const m = /^(\w) (\d+) ([\d.]+) ([^]+)$/.exec(line);
    if (!m || (m[4].startsWith(".") && m[4] !== asked)) return [];
    const dir = m[1] === "d";
    return dir || (m[1] === "f" && kindOf(m[4])) ? [{ name: m[4], dir, size: Number(m[2]), time: m[3] }] : [];
  }).sort((a, b) => b.dir - a.dir || order(a.name, b.name));
}

// First row to show so that `sel` is in sight with a margin, moving as little as possible.
export function scrollTo(top, sel, rows, total, margin = 2) {
  const m = Math.min(margin, Math.floor((rows - 1) / 2));
  return Math.max(0, Math.min(total - rows, Math.max(sel + m - rows + 1, Math.min(top, sel - m))));
}

// The folder a space is named after: where its first terminal is now, in tab order, as Herdr
// does. Not `space.folder`, which is only where the space was made.
export function spaceFolder(space, panes) {
  for (const tab of space?.tabs ?? []) {
    const pane = panes.find((p) => p.tab === tab.id && p.terminal && p.cwd);
    if (pane) return pane.cwd;
  }
  return space?.folder || null;
}

export const neighbours = (list, i) => [list[i + 1], list[i - 1]].filter((e) => e && !e.dir);
