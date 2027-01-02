// The frame bits of the panels drawn in the skin's characters (Images, rules in Usage).
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme } from "herdr";
import { skin } from "./look.js";
import { action as pressed, fill } from "./draw.js";
import { panelMode, switchPanelMode } from "./panels.js";

// +-- title -- detail ------------------------- [right] +
export function header(title, detail, right, t = theme()) {
  const s = skin();
  return h_flex().flex_none().gap(4).items_center().whitespace_nowrap().text_color(t.dim)
    .child(div().flex_none().child(`${s.tl}${s.h}${s.h}`))
    .child(div().flex_none().text_color(t.accent).child(title))
    .when(Boolean(detail), (el) => el.child(div().flex_none().child(`${s.h}${s.h}`)).child(div().min_w(0).truncate().text_color(t.muted).child(detail)))
    .child(fill(s.h, t.dim))
    .children(right ?? [])
    .child(div().flex_none().child(s.tr));
}

// == label ===================
export function rule(label, t = theme(), color = t.dim) {
  const s = skin();
  return h_flex().flex_none().gap(4).text_color(color).whitespace_nowrap().child(`${s.rule}${s.rule} ${label} `).child(fill(s.rule, t.dim));
}

// [ label ]
export function button(id, label, action, t = theme(), color = pressed(t)) {
  return div().id(id).flex_none().text_color(color).hover((x) => x.text_color(t.foreground))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(action).child(`[${label}]`);
}

// The header switch: [overlay|tab]. leaving: runs just before the panel moves.
export function modeSwitch(id, t = theme(), leaving = null) {
  const mode = panelMode();
  const opt = (m) => div().id(`mode-${id}-${m}`).flex_none().text_color(mode === m ? t.foreground : pressed(t)).hover((x) => x.text_color(t.foreground))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(() => { if (m !== mode) leaving?.(); switchPanelMode(id, m); }).child(m);
  return h_flex().flex_none().gap(0).text_color(t.dim).child("[").child(opt("overlay")).child("|").child(opt("tab")).child("]");
}
