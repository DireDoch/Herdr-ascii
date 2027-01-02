// Theme button, spaces (each with its windows' icons), agents, then Settings / Add machine.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, agents, panes, run, theme, nextCommand, setAgentOrder, updates, layout, shared, setShared, openOverlay, notify } from "herdr";
import { action, fill, marker, btn } from "../ui/draw.js";
import { skin } from "../ui/look.js";
import { icon, iconStrip, iconRoom } from "../ui/icons.js";
import { applyLook, applyTheme } from "../themes/themes.js";
import { openGames } from "../games/games.js";
import { togglePanel, togglePopup } from "../ui/panels.js";
import { find } from "../base/paths.js";
import { startBudgets, budgetLine } from "../usage/budgetstate.js";

const RANK = { blocked: 0, done: 1, working: 2, idle: 3 };

// Herdr's rule: the sidebar is a rail when narrower than 160px (collapse button or a drag).
const width = () => find(layout(), "sidebar")?.size?.px ?? Infinity;

function expand() {
  setShared("sidebar.collapsed", false);
  run("layout.resize", { id: "sidebar", px: shared("sidebar.width") ?? 268 });
}

export default class Sidebar extends View {
  init(_props, cx) {
    // ctrl-shift-s / ctrl-shift-g ("ascii.picker" / "ascii.games" in keys.json) land here;
    // `herdr-app do ascii.look.tui.gothic.light` too.
    const obey = (c) => {
      if (c === "picker") togglePopup("picker");
      else if (c.startsWith("look.")) return applyLook(c.slice(5));
      else if (c.startsWith("theme.")) return applyTheme(c.slice(6));
      else if (c === "games") openGames();
      else if (c === "viewer") togglePanel("viewer");
    };
    cx.spawn(async () => {
      for (;;) {
        const c = await nextCommand();
        try { await obey(c); } catch (e) { notify({ title: `ascii.${c}`, body: String(e?.message ?? e), level: "error" }); } // and go on listening
      }
    });
    startBudgets(cx);
  }

  render() {
    const t = theme(), s = skin();
    const byPriority = (a, b) => (b.pinned - a.pinned) || (RANK[a.status] - RANK[b.status]) || (b.seq - a.seq);
    const grouped = shared("ascii.agentSort") === "space";
    const all = agents();
    // Grouped: each space's agents together, in sidebar order; else most urgent first.
    const groups = grouped
      ? spaces().map((p) => ({ space: p, list: all.filter((a) => a.space === p.id).sort(byPriority) })).filter((g) => g.list.length)
      : [{ space: null, list: all.slice().sort(byPriority) }];
    const list = groups.flatMap((g) => g.list);
    setAgentOrder(list.map((a) => a.address));
    const link = (id, label, run) => div().id(id).flex_none().text_color(action(t)).hover((x) => x.text_color(t.foreground)).on_click(run).child(label);
    const heading = (label, button) => h_flex().flex_none().gap(4).text_color(t.dim).child(`${s.rule}${s.rule} ${label} `).child(fill(s.rule, t.dim))
      .when(Boolean(button), (el) => el.child(button));
    // Row: [*] name (branch) marker; under it the space's windows as icons, in tab then pane order,
    // then its token budget bar (budgetstate.js) when it has one.
    const ps = panes(), room = iconRoom(Math.min(width(), 480) - 52);
    const space = (p) => v_flex().id(`sp-${p.id}`).px(4).py(1).gap(1).when(p.active, (el) => el.bg(t.selected)).hover((x) => x.bg(t.hover))
      .on_click(() => run("space.select", { id: p.id }))
      .child(h_flex().gap(6).items_center()
        .child(div().flex_none().text_color(p.active ? t.accent : t.dim).child(s.check[p.active ? 0 : 1]))
        .child(div().flex_1().min_w(0).truncate().text_color(p.active ? t.foreground : t.muted).child(p.name))
        .when(Boolean(p.branch), (el) => el.child(div().flex_none().max_w(110).truncate().text_color(t.dim).child(`(${p.branch})`)))
        .child(marker(p.status, `sp-${p.id}`)))
      .child(h_flex().pl(30).min_w(0).child(iconStrip(p, room, ps)))
      .children([budgetLine(p, Math.min(width(), 480))].filter(Boolean)); // token budget bar, if set
    const agent = (a) => h_flex().id(`ag-${a.address}`).gap(6).items_center().hover((x) => x.bg(t.hover))
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); run("terminal.peek", { terminal: a.address }); })
      .child(marker(a.status, `ag-${a.address}`))
      .child(icon(a.program, a.status, `ag-${a.address}`))
      .child(div().flex_1().min_w(0).truncate().text_color(a.focused ? t.foreground : t.muted).child(a.program?.name ?? a.title))
      .when(!grouped, (el) => el.child(div().flex_none().text_color(t.dim).child(a.space_name)))
      .child(link(`pin-${a.address}`, s.pin[a.pinned ? 0 : 1], (_e, cx) => { cx.stop_propagation(); run("terminal.pin", { terminal: a.address, pinned: !a.pinned }); }));
    if (width() < 160) return this.rail(t, s, list, link);
    return v_flex().id("root").size_full().p(10).gap(8).bg(t.chrome).text_size(13)
      .child(link("theme-btn", btn("Theme ^⇧S"), () => togglePopup("picker")))
      .child(heading("spaces", link("space-new", btn("+", true), () => run("space.new"))))
      .child(v_flex().id("spaces").flex_1().gap(4).overflow_y_scrollbar().children(spaces().map(space)))
      .child(heading(`agents (${list.length})`, link("sort", "(o)", () => openOverlay({ mod: "ascii", kind: "popup", frame: "none", width: 230, height: 96, props: { role: "sort" } }))))
      .child(v_flex().id("agents").flex_1().gap(4).overflow_y_scrollbar()
        .when(list.length === 0, (el) => el.child(div().text_color(t.dim).child("  no agents running")))
        .children(groups.flatMap((g) => [
          ...(g.space ? [div().text_color(t.dim).truncate().child(`${s.h} ${g.space.name}`)] : []),
          ...g.list.map(agent),
        ])))
      .child(heading(""))
      .child(h_flex().flex_none().gap(10)
        .child(link("settings", btn(updates().app.ready ? "Settings *" : "Settings"), () => run("app.settings")))
        .child(link("machine", btn("+ Machine"), () => run("mod.open", { name: "machine-add" }))));
  }

  // Collapsed: [~] theme, [n] per space, one icon per agent (status colour, animated), >> expand, [#] settings, [+] machine.
  rail(t, s, list, link) {
    const rule = () => div().flex_none().text_color(t.dim).child(s.rule.repeat(3));
    return v_flex().id("root").size_full().py(10).gap(8).items_center().bg(t.chrome).text_size(13)
      .child(link("theme-btn", btn("~", true), () => togglePopup("picker")))
      .child(rule())
      .child(link("space-new", btn("+", true), () => run("space.new")))
      .child(v_flex().id("spaces").flex_1().gap(4).items_center().overflow_y_scrollbar().children(spaces().map((p) =>
        div().id(`sp-${p.id}`).flex_none().px(3).when(p.active, (el) => el.bg(t.selected)).hover((x) => x.text_color(t.foreground))
          .text_color(p.status && p.status !== "idle" ? t[p.status] : p.active ? t.accent : t.dim)
          .on_click(() => run("space.select", { id: p.id }))
          .child(btn(String(p.index), true)))))
      .child(rule())
      .child(v_flex().id("agents").flex_1().gap(4).items_center().overflow_y_scrollbar().children(list.map((a) =>
        div().id(`ag-${a.address}`).flex_none().on_click(() => run("pane.focus", { pane: a.pane })).child(icon(a.program, a.status, `r-${a.address}`, 15)))))
      .child(link("expand", ">>", () => expand()))
      .child(rule())
      .child(link("settings", btn(updates().app.ready ? "*" : "#", true), () => run("app.settings")))
      .child(link("machine", btn("+", true), () => run("mod.open", { name: "machine-add" })));
  }
}
