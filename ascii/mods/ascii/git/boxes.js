// What opens over the lists: branches, tags, stashes, merges, search, and the keys.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import * as K from "../base/keys.js";
import { ROW, line, cell, rest } from "../ui/frame.js";

// Sizes are given, not guessed from the content: a scroll area needs them here.
export function boxView(area, { box, data, loaded, pick }, c) {
  const help = box.kind === "help", w = Math.min(area.w, help ? 860 : 640), wide = w - 18;
  const around = v_flex().id("git-box").absolute().left(area.x + Math.floor((area.w - w) / 2)).top(area.y).w(w).max_h(area.h).p(8).gap(4)
    .bg(c.frame).border(1).border_color(c.focus).overflow_hidden();
  const title = h_flex().w(wide).h(ROW).flex_none().gap(8).child(rest(box.title, c.accent)).child(cell(help ? "? or Esc closes" : "↑↓ choose   ⏎ go   Esc closes", c.muted));
  if (help) {
    const sections = K.helpSections(), size = (list) => list.reduce((n, s) => n + s.lines.length + 1, 0);
    const two = wide >= 760, half = sections.findIndex((_, i) => size(sections.slice(0, i + 1)) * 2 >= size(sections)) + 1;
    const columns = two ? [sections.slice(0, half), sections.slice(half)] : [sections], tall = Math.max(...columns.map(size)) * ROW;
    const column = (list) => v_flex().flex_none().w(Math.floor(wide / columns.length) - 8).children(list.flatMap((s) => [
      cell(s.title, c.accent).h(ROW),
      ...s.lines.map((l) => h_flex().h(ROW).gap(8).child(div().flex_none().w(70).text_color(c.strong).child(l.keys)).child(rest(l.label, c.muted)))]));
    return around.child(title).child(div().id("git-help").w(wide).h(Math.max(ROW, Math.min(tall, area.h - 44))).flex_none().overflow_y_scrollbar()
      .child(h_flex().items_start().gap(8).children(columns.map(column))));
  }
  const SHOWN = Math.max(1, Math.min(12, Math.floor((area.h - 100) / (ROW + 4))));
  const items = K.boxItems(box, data), from = Math.max(0, Math.min(box.sel - Math.floor(SHOWN / 2), items.length - SHOWN));
  const none = box.query ? "nothing matches" : box.kind === "search" ? "type words, an author or a hash" : "none";
  const some = box.kind === "search" || box.kind === "merges" ? `in the ${loaded} commits loaded` : "";
  return around.child(title)
    .child(h_flex().w(wide).h(ROW).flex_none().gap(8).child(cell(box.kind === "search" ? "/" : "filter", c.muted)).child(rest(`${box.query}▏`, c.strong)))
    .children(items.slice(from, from + SHOWN).map((e, k) => line(`box-${from + k}`, from + k === box.sel, c).w(wide)
      .on_click((_e, cx) => pick(e.hash, cx)).child(rest(e.label, c[e.kind])).child(cell(e.note, c.muted))))
    .child(cell(items.length ? `${box.sel + 1}/${items.length} ${some}` : `${none} ${some}`, c.muted));
}
