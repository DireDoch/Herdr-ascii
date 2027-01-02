// The detail frame: a commit and its files, or one file's diff.
import { div } from "gpui-kit";
import { inside, frame, lines, line, cell, rest, empty, CHAR } from "../ui/frame.js";

const digits = (rows) => String(rows.reduce((n, r) => Math.max(n, r.old ?? 0, r.new ?? 0), 0)).length;
// Characters a line of text, and a line of a diff, can have in a frame.
export const textCols = (rect) => Math.max(10, Math.floor((rect.w - 2 - 30) / CHAR));
export const diffCols = (rect) => Math.max(10, textCols(rect) - 16);

export function commitView(rect, { title, rows, file, on, scroll, pick }, c) {
  const row = (i) => {
    const r = rows[i];
    if (r.file === undefined) return line(`row-${i}`, false, c).child(cell(r.text, c[r.ink] ?? c.text));
    return line(`row-${i}`, on && r.file === file, c)
      .child(div().flex_none().w(12).text_color(r.code === "A" ? c.good : r.code === "D" ? c.bad : c.warn).child(r.code))
      .child(rest(r.from ? `${r.from} → ${r.path}` : r.path, c.text))
      .children(r.binary ? [cell("binary", c.muted)] : [cell(`+${r.add}`, c.good), cell(`-${r.del}`, c.bad)]);
  };
  return frame("git-detail", rect, { title, on, thick: true }, rows.length ? lines("detail-rows", inside(rect), { count: rows.length, key: (i) => rows[i].key, row, scroll, pick }) : empty("", c), c);
}

const MARK = { add: "+", del: "-" };
export function diffView(rect, { id, title, right, rows, on, scroll, wait }, c) {
  const wide = digits(rows), ink = { add: c.good, del: c.bad, hunk: c.accent, note: c.muted, same: c.text };
  const row = (i) => {
    const r = rows[i], number = (n) => cell(String(n ?? "").padStart(wide), c.muted);
    const el = line(`row-${i}`, false, c);
    if (r.kind === "hunk" || r.kind === "note") return el.child(cell(r.text, ink[r.kind]));
    return el.child(number(r.old)).child(number(r.new)).child(cell(`${r.more ? " " : MARK[r.kind] ?? " "}${r.text}`, ink[r.kind]));
  };
  return frame("git-detail", rect, { title, right, on, thick: true }, rows.length ? lines(id, inside(rect), { count: rows.length, key: (i) => rows[i].key, row, scroll, pick: () => {} }) : empty(wait, c), c);
}
