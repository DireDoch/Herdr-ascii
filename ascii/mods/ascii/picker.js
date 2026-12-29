// The look picker popup (ctrl-shift-s), two pages (Tab switches):
//   Theme  the colours: themepanel.js
//   Look   skin, dark/light for Herdr ASCII's own palettes, animations, and a
//          Budgets row that opens the token budgets popup (budgetpanel.js)
// On Look: ↑↓ move the cursor; ←→ change the mode or the animations switch on their
// rows; Space applies and stays open (to compare); Enter applies and closes; Esc closes.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, closeOverlay, theme, shared, setShared } from "herdr";
import {
  SKINS, ICONS, skin, mode, animations, setAnimations,
  applySkin, setMode, alpha, fill, popupBox, toggle,
} from "./skins.js";
import { openBudgets, config as budgetConfig } from "./budgetstate.js";
import { fmt } from "./usagedata.js";
import { ThemePanel } from "./themepanel.js";

const MODES = ["dark", "light", "auto"];
const ROWS = [
  ...SKINS.map((s) => ({ kind: "skin", s })),
  { kind: "mode" },
  { kind: "anim" },
  { kind: "budgets" },
];
const PREVIEW = ["claude", "gemini", "shell"];

export default class ThemePicker extends View {
  init(_props, cx) {
    this.page = "theme";
    this.themes = new ThemePanel(cx);
    this.at = Math.max(0, ROWS.findIndex((r) => r.kind === "skin" && r.s.id === skin().id));
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
  }

  dismiss() { closeOverlay(props().overlay); }

  // A colour changed just before closing is still saved.
  close() {
    if (shared("ascii.picker") === props().overlay) setShared("ascii.picker", null);
    return this.themes.editor?.flush();
  }

  // Apply row r; step: -1/+1 for the mode row (←→), 0 for Space/Enter/click.
  act(r, step = 0) {
    if (r.kind === "skin") { if (r.s.ready) applySkin(r.s); return r.s.ready; }
    if (r.kind === "mode") { const i = MODES.indexOf(mode()); setMode(MODES[(i + (step || 1) + MODES.length) % MODES.length]); return false; }
    if (r.kind === "anim") { setAnimations(step ? step > 0 : !animations()); return false; }
    if (r.kind === "budgets") { this.dismiss(); openBudgets(); return false; }
    return false;
  }

  render() {
    const t = theme(), cur = skin();
    const section = (label) => h_flex().flex_none().h(18).text_color(t.dim).child(`${cur.tl}${cur.h}${cur.h} ${label} `).child(fill(cur.h, t.dim)).child(cur.tr);
    const cursor = (i) => div().w(10).flex_none().text_color(t.accent).child(i === this.at ? ">" : " ");
    const radio = (on) => div().flex_none().text_color(on ? t.accent : t.dim).child(cur.radio[on ? 0 : 1]);
    const line = (i, id) => h_flex().id(id).flex_none().w_full().min_w(0).overflow_hidden().px(6).h(22).gap(8).items_center()
      .when(i === this.at, (el) => el.bg(alpha(t.accent, "2e")))
      .on_click((_e, cx) => { this.at = i; this.act(ROWS[i]); cx.notify(); });

    // Three icons as that skin would draw them.
    const preview = (s) => h_flex().w(62).flex_none().gap(4).items_center().children(PREVIEW.map((k) => {
      if (s.icons === "svg" || s.icons === "svg-mono") {
        const path = `icons/${k}.svg`;
        return k === "claude" && s.icons === "svg" ? image(path).w(13).h(13).flex_none() : svg(path).size(13).flex_none().text_color(k === "shell" ? t.dim : t.muted);
      }
      return div().flex_none().text_color(k === "shell" ? t.dim : t.muted).child(ICONS[k][s.glyphs]);
    }));
    const row = (r, i) => {
      if (r.kind === "skin") return line(i, `skin-${r.s.id}`).text_color(r.s.ready ? t.foreground : t.dim)
        .child(cursor(i)).child(radio(r.s.id === cur.id)).child(div().w(52).flex_none().child(r.s.name))
        .child(div().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().text_color(t.muted).child(r.s.sample))
        .child(preview(r.s));
      if (r.kind === "mode") return line(i, "mode").text_color(t.foreground)
        .child(cursor(i)).child(div().w(96).flex_none().child("Mode"))
        .child(h_flex().gap(4).children(MODES.map((m) => {
          const on = mode() === m;
          return div().id(`mode-${m}`).flex_none().px(6).h(18).flex().items_center()
            .bg(on ? t.accent : alpha(t.dim, "00")).text_color(on ? t.accent_foreground : t.dim)
            .hover((x) => x.text_color(on ? t.accent_foreground : t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); this.at = i; setMode(m); cx.notify(); })
            .child(m === "auto" ? "auto (system)" : m);
        })))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child("for the herdr ascii palettes"));
      if (r.kind === "budgets") {
        const b = budgetConfig();
        return line(i, "budgets").text_color(t.foreground)
          .child(cursor(i)).child(div().w(96).flex_none().child("Budgets"))
          .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(b.amount ? `${fmt(b.amount)}/${b.period === "weekly" ? "week" : "day"} · warn ${b.thresholds.join("/")}%` : "off · set one per space or a default"))
          .child(div().flex_none().text_color(t.dim).child("⏎ edit"));
      }
      return line(i, "anim").text_color(t.foreground)
        .child(cursor(i)).child(div().w(96).flex_none().child("Animations"))
        .child(toggle("anim-toggle", animations(), (_e, cx) => { cx.stop_propagation(); this.at = i; setAnimations(!animations()); cx.notify(); }));
    };

    const first = { skin: 0, options: SKINS.length };
    const tab = (id, label) => div().id(`page-${id}`).flex_none().cursor_pointer().text_color(this.page === id ? t.accent : t.dim)
      .hover((x) => x.text_color(t.foreground)).on_click((_e, cx) => { this.page = id; cx.notify(); }).child(`${cur.l}${this.page === id ? "*" : " "}${label} ${cur.r}`);
    const look = () => ROWS.flatMap((r, i) => [
      ...(i === first.skin ? [section("skin")] : i === first.options ? [section("options")] : []),
      row(r, i),
    ]);
    const busy = Boolean(this.themes.editor);
    return popupBox(t, true).id("picker").gap(8).track_focus(this.handle)
      // Esc in a text field is Herdr's "close the popup": step back one level instead.
      .when(this.page === "theme" && this.themes.nested(), (el) => el.on_action("overlay.close", (_e, cx) => {
        this.themes.key({ key: "escape" }, cx);
        this.handle.focus();
        cx.stop_propagation();
        cx.notify();
      }))
      .on_key_down((e, cx) => {
        // Text fields get their own keys; only Esc and the arrows are ours there.
        // (Herdr keeps Tab for itself.)
        if (!busy && e.key === (this.page === "theme" ? "l" : "t")) this.page = this.page === "theme" ? "look" : "theme";
        else if (this.page === "theme") {
          if (!this.themes.key(e, cx)) { if (e.key === "escape") this.dismiss(); return; }
          if (!this.themes.editor) this.handle.focus();
        } else {
          const n = ROWS.length, r = ROWS[this.at];
          if (e.key === "escape") return this.dismiss();
          if (e.key === "down") this.at = (this.at + 1) % n;
          else if (e.key === "up") this.at = (this.at + n - 1) % n;
          else if ((e.key === "left" || e.key === "right") && (r.kind === "mode" || r.kind === "anim")) this.act(r, e.key === "left" ? -1 : 1);
          else if (e.key === "space") this.act(r);
          else if (e.key === "enter") { if (this.act(r)) return this.dismiss(); }
          else return;
        }
        cx.stop_propagation();
        cx.notify();
      })
      .when(!busy, (el) => el.child(h_flex().flex_none().gap(8).items_center().child(tab("theme", "Theme")).child(tab("look", "Look")).child(fill(cur.h, t.dim))))
      .when(this.page === "theme", (el) => el.child(this.themes.render()))
      .when(this.page === "look", (el) => el.child(v_flex().flex_1().min_h(0).gap(4).children(look())))
      .when(!busy, (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(this.page === "theme"
        ? "↑↓ move  ⏎ apply  c copy  n new  e edit  Del delete  l look  Esc close"
        : "↑↓ move  ←→ change  ␣ try  ⏎ apply  t theme  Esc close")));
  }
}
