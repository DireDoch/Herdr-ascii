// Pane header: +-- $_ fish -- ~/dir ------------ [|] [|][-][Z][x]+
import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home } from "herdr";
import { skin, action, fill, marker, icon, btn } from "./skins.js";

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class Pane extends View {
  render() {
    const t = theme(), s = skin();
    const p = panes().find((x) => x.pane === props()?.pane);
    if (!p) return div();
    const pane = p.pane, line = p.focused ? t.accent : t.dim;
    const name = ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const button = (label, command, args) => div().id(`ph-${label}-${pane}`).flex_none().text_color(action(t))
      .hover((x) => x.text_color(t.foreground))
      .on_click((_e, cx) => { cx.stop_propagation(); run(command, args); })
      .child(btn(label, true, s));
    return h_flex().id(`ph-${pane}`).size_full().px(6).gap(4).items_center().bg(t.background).text_size(12).whitespace_nowrap()
      .on_click(() => run("pane.focus", { pane }))
      .child(div().flex_none().text_color(line).child(`${s.tl}${s.h}${s.h}`))
      .child(icon(p.terminal ? p.program : null, p.status, `ph-${pane}`))
      .child(div().flex_none().max_w(220).truncate().text_color(t.foreground).child(name))
      .child(div().flex_none().text_color(line).child(`${s.h}${s.h}`))
      .child(div().min_w(0).truncate().text_color(t.dim).child(folder(p.cwd)))
      .child(fill(s.h, line))
      .child(marker(p.status, pane))
      .child(button(s.v, "pane.split", { direction: "right", pane }))
      .child(button(s.h, "pane.split", { direction: "down", pane }))
      .child(button("Z", "pane.zoom", { pane }))
      .child(button("x", "pane.close", { pane }))
      .child(div().flex_none().text_color(line).child(s.tr));
  }
}
