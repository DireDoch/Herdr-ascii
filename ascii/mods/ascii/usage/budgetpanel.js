// The budgets popup (role "budgets"): opened from a space's budget bar in the
// sidebar or from the look picker's "Budgets" row.
//   Period   daily | weekly           the default for every space
//   Default  tokens per period        0 = no budget unless a space sets one
//   Warn at  threshold preset         a toast once per threshold per period
//   one row per space                 its own amount (else "default"), bar, use
// ↑↓ move; ←→ step (period, preset, amount ladder); type 2.5m / 750k / 12 (= 12M)
// then ⏎ to set; ⌫ clears the typing, or puts a space back on the default; Esc closes.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, closeOverlay, theme, shared, setShared } from "herdr";
import { opened, closed } from "../ui/panels.js";
import { action, alpha, fill, popupBox } from "../ui/draw.js";
import { skin } from "../ui/look.js";
import * as B from "./budgets.js";
import { fmt } from "./usagedata.js";
import { config, saveConfig, spaceList, rows, scan, budgetBar, levelColor, usage } from "./budgetstate.js";

const PRESETS = [[80, 100], [50, 80, 100], [75, 90, 100], [90, 100], [100]];
const TYPED = /^[0-9.kmbKMB]$/;

export default class Budgets extends View {
  init(_props, cx) {
    opened("budgets");
    this.at = 0; this.typed = "";
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
  }

  dismiss() { closeOverlay(props().overlay); }

  // Closing re-reads the logs so a changed period or amount warns right away.
  close() {
    closed("budgets");
    scan(true);
  }

  items() {
    return [{ kind: "period" }, { kind: "amount" }, { kind: "warn" }, ...spaceList().map((s) => ({ kind: "space", s }))];
  }

  // Change item `it`: step -1/+1 (←→), or set `value` (typed amount, or null = back to default).
  change(it, step, value) {
    const c = config();
    if (it.kind === "period") c.period = B.PERIODS[(B.PERIODS.indexOf(c.period) + (step || 1) + B.PERIODS.length) % B.PERIODS.length];
    else if (it.kind === "warn") {
      const i = PRESETS.findIndex((p) => p.join() === c.thresholds.join());
      c.thresholds = PRESETS[(i + (step || 1) + PRESETS.length) % PRESETS.length];
    } else if (it.kind === "amount") c.amount = value !== undefined ? value ?? c.amount : B.stepAmount(c.amount, step);
    else if (it.kind === "space") {
      const own = c.spaces[it.s.id] ?? {};
      const amount = value !== undefined ? value : B.stepAmount(own.amount ?? c.amount, step);
      if (amount == null) delete own.amount; else own.amount = amount;
      if (Object.keys(own).length) c.spaces[it.s.id] = own; else delete c.spaces[it.s.id];
    }
    saveConfig(c);
  }

  render() {
    const t = theme(), s = skin(), c = config(), list = this.items(), byId = new Map(rows().map((r) => [r.id, r]));
    const section = (label) => h_flex().h(18).text_color(t.dim).child(`${s.tl}${s.h}${s.h} ${label} `).child(fill(s.h, t.dim)).child(s.tr);
    const cursor = (i) => div().w(10).flex_none().text_color(t.accent).child(i === this.at ? ">" : " ");
    const pill = (id, label, on, onClick) => div().id(id).flex_none().px(6).h(18).flex().items_center()
      .bg(on ? action(t) : alpha(t.dim, "00")).text_color(on ? t.background : action(t))
      .hover((x) => x.text_color(on ? t.background : t.foreground)).on_click(onClick).child(label);
    const stepper = (i, label) => h_flex().gap(4).items_center()
      .child(div().id(`dn-${i}`).flex_none().text_color(action(t)).hover((x) => x.text_color(t.foreground))
        .on_click((_e, cx) => { cx.stop_propagation(); this.at = i; this.change(list[i], -1); cx.notify(); }).child(s.l + "-" + s.r))
      .child(div().w(64).flex_none().text_color(t.foreground).child(i === this.at && this.typed ? `${this.typed}_` : label))
      .child(div().id(`up-${i}`).flex_none().text_color(action(t)).hover((x) => x.text_color(t.foreground))
        .on_click((_e, cx) => { cx.stop_propagation(); this.at = i; this.change(list[i], 1); cx.notify(); }).child(s.l + "+" + s.r));
    const line = (i, id) => h_flex().id(id).w_full().min_w(0).overflow_hidden().px(6).h(22).gap(8).items_center()
      .when(i === this.at, (el) => el.bg(alpha(t.accent, "2e")))
      .on_click((_e, cx) => { this.at = i; this.typed = ""; cx.notify(); });

    const row = (it, i) => {
      if (it.kind === "period") return line(i, "b-period").text_color(t.foreground).child(cursor(i)).child(div().w(80).flex_none().child("Period"))
        .child(h_flex().gap(4).children(B.PERIODS.map((p) => pill(`b-per-${p}`, p, c.period === p, (_e, cx) => {
          cx.stop_propagation(); this.at = i; const n = config(); n.period = p; saveConfig(n); cx.notify();
        }))));
      if (it.kind === "warn") return line(i, "b-warn").text_color(t.foreground).child(cursor(i)).child(div().w(80).flex_none().child("Warn at"))
        .child(div().flex_none().text_color(t.foreground).child(c.thresholds.map((p) => `${p}%`).join(" ")))
        .child(div().flex_none().text_color(t.dim).child("←→"));
      if (it.kind === "amount") return line(i, "b-amount").text_color(t.foreground).child(cursor(i)).child(div().w(80).flex_none().child("Default"))
        .child(stepper(i, c.amount ? fmt(c.amount) : "off"))
        .child(div().flex_none().text_color(t.dim).child(c.period === "weekly" ? "tok/week" : "tok/day"));
      const own = c.spaces[it.s.id]?.amount, r = byId.get(it.s.id);
      return line(i, `b-sp-${it.s.id}`).child(cursor(i))
        .child(div().w(80).flex_none().truncate().text_color(t.foreground).child(it.s.name))
        .child(stepper(i, own == null ? (c.amount ? `=${fmt(c.amount)}` : "off") : own ? fmt(own) : "off"))
        .child(r ? budgetBar(r, 8, `p-${it.s.id}`) : div())
        .child(div().flex_1().min_w(0).truncate().text_color(r ? levelColor(r.level, t) : t.dim)
          .child(r ? `${fmt(r.used)} ${Math.round(r.frac * 100)}%` : usage() ? "" : "not read yet"));
    };

    return popupBox(t, true).id("budgets").track_focus(this.handle)
      .on_key_down((e, cx) => {
        const n = list.length, it = list[this.at];
        const ch = e.key_char ?? (e.key.length === 1 ? e.key : "");
        if (e.key === "escape") { if (!this.typed) return this.dismiss(); this.typed = ""; }
        else if (e.key === "down") { this.at = (this.at + 1) % n; this.typed = ""; }
        else if (e.key === "up") { this.at = (this.at + n - 1) % n; this.typed = ""; }
        else if (e.key === "left" || e.key === "right") { this.typed = ""; this.change(it, e.key === "left" ? -1 : 1); }
        else if (e.key === "space" && (it.kind === "period" || it.kind === "warn")) this.change(it, 1);
        else if (TYPED.test(ch) && (it.kind === "amount" || it.kind === "space")) this.typed += ch;
        else if (e.key === "backspace") {
          if (this.typed) this.typed = this.typed.slice(0, -1);
          else if (it.kind === "space") this.change(it, 0, null);
        } else if (e.key === "enter") {
          const v = B.parseAmount(this.typed);
          if (v != null && (it.kind === "amount" || it.kind === "space")) this.change(it, 0, v);
          else if (!this.typed) return this.dismiss();
          this.typed = "";
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(section(`budgets · ${c.period === "weekly" ? "this week" : "today"}`))
      .children(list.slice(0, 3).map((it, i) => row(it, i)))
      .child(section("spaces (= uses the default)"))
      .child(v_flex().id("b-spaces").flex_1().min_h(0).overflow_y_scrollbar().children(list.slice(3).map((it, i) => row(it, i + 3))))
      .child(div().pt(4).text_size(11).text_color(t.dim).whitespace_normal()
        .child("↑↓ move  ←→ step  type 2.5m/750k ⏎ set  ⌫ default  Esc close · tokens include cache reads, read from local logs"));
  }
}
