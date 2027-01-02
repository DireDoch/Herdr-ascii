// What every frame over the scene is made of. No skin: only the theme counts here.
import { div } from "gpui-kit";
import { h_flex, v_flex, Scrollbar, v_virtual_list } from "gpui-base";

export const ROW = 20, TITLE = 24, CHAR = 7.25; // CHAR: one letter at text size 12

const at = (el, r) => el.absolute().left(r.x).top(r.y).w(r.w).h(r.h);

// A frame: a title line, then its content. on: it has the keyboard. thick: it can lie over
// the scene's subject.
export function frame(id, r, { title, right = [], on = false, thick = false }, content, c) {
  return at(v_flex().id(id), r).bg(thick ? c.thick : c.glass).border(1).border_color(on ? c.focus : c.line).overflow_hidden()
    .child(h_flex().h(TITLE).flex_none().px(8).gap(8).items_center()
      .child(div().flex_1().min_w(0).truncate().text_color(on ? c.accent : c.muted).child(title)).children(right))
    .child(content);
}
// Room for the content, in whole rows: a list then always starts at a row's top.
export const inside = (r) => ({ w: r.w - 2, h: Math.max(0, Math.floor((r.h - TITLE - 2) / ROW)) * ROW });

// Rows of one height, only the visible ones drawn. Clicks come by key: a row in such a
// list can't have a handler of its own.
export function lines(id, size, { count, key, row, scroll, pick }) {
  const list = v_virtual_list(id, count, ROW, key, (range) => Array.from({ length: range.end - range.start }, (_, k) => row(range.start + k)));
  return div().relative().flex_none().w(size.w).h(size.h)
    .child(list.when(Boolean(scroll), (l) => l.track_scroll(scroll)).on_item_click(pick).size_full())
    .child(Scrollbar.vertical(id).absolute().inset_0());
}
export const line = (id, on, c) => h_flex().id(id).h(ROW).w_full().flex_none().gap(8).px(8).items_center().overflow_hidden().when(on, (e) => e.bg(c.selected)).hover((x) => x.bg(on ? c.selected : c.hover));

export const cell = (text, ink) => div().flex_none().text_color(ink).child(text);
export const rest = (text, ink) => div().flex_1().min_w(0).truncate().text_color(ink).child(text);
export const empty = (text, c) => div().flex_1().p(8).whitespace_normal().text_color(c.muted).child(text);

// on: the choice in use, among several; it does nothing more, so it isn't lit as a button.
export function button(id, label, c, action, on = false) {
  return div().id(id).flex_none().text_color(on ? c.text : c.action).hover((x) => x.text_color(c.text))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
}

// A name in a small box: a branch, a tag.
export const label = (text, ink, c, full = false) => h_flex().flex_none().max_w(150).h(16).px(4).items_center().overflow_hidden().text_size(11).rounded(3).border(1).border_color(ink)
  .text_color(full ? c.frame : ink).when(full, (e) => e.bg(ink)).child(div().min_w(0).truncate().child(text));
