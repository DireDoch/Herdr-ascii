// Changes: what is not committed, by state.
import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { count, plural } from "./rows.js";
import { inside, frame, lines, line, cell, rest, empty, button } from "./frame.js";

export function changesView(rect, { repo, rows, sel, on, thick, scroll, pick, commitTool }, c) {
  const size = inside(rect), files = rows.filter((r) => !r.head).length;
  const row = (i) => {
    const r = rows[i];
    if (r.head) return h_flex().id(`row-${i}`).h(20).w_full().px(8).items_center().text_color(c[r.kind]).child(`${r.label} (${r.files})`);
    const cutAt = r.path.lastIndexOf("/", r.path.length - 2) + 1;
    return line(`row-${i}`, i === sel, c)
      .child(div().flex_none().w(12).text_color(c[r.kind]).child(r.code))
      .child(h_flex().flex_1().min_w(0).overflow_hidden()
        .child(div().min_w(0).truncate().text_color(c.muted).child(r.path.slice(0, cutAt)))
        .child(cell(r.path.slice(cutAt), c.text)))
      .when(Boolean(r.from), (e) => e.child(div().flex_none().max_w(180).truncate().text_color(c.muted).child(`← ${r.from}`)))
      .children(r.binary ? [cell("binary", c.muted)] : r.add === undefined ? [] : [cell(`+${r.add}`, c.good), cell(`-${r.del}`, c.bad)]);
  };
  return frame("git-changes", rect, { title: `Changes   ${plural(files, "file")}`, on, thick, right: [button("commit-tool", "diff & commit", c.muted, c, commitTool)] },
    rows.length ? lines("change-rows", size, { count: rows.length, key: (i) => rows[i].key, row, scroll, pick })
      : empty(repo.error ?? (repo.loaded ? "Nothing to commit, the working tree is clean." : "Looking at the working tree..."), c), c);
}
