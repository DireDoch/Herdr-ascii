// The look picker popup (ctrl-shift-s), two pages (Tab switches):
//   Theme  the colours: themepanel.js
//   Look   skin, dark/light for Herdr ASCII's own palettes, animations, how much of
//          the scenery and of the big panels over it shows (env/scenery.js), and a Budgets row
//          that opens the token budgets popup (budgetpanel.js)
// On Look: ↑↓ move the cursor; ←→ change the mode, the animations switch or the scenery on
// their rows; Space applies and stays open (to compare); Enter applies and closes; Esc closes.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex, Slider, SliderState, SliderTrack, SliderIndicator, SliderThumb } from "gpui-base";
import { props, closeOverlay, theme, shared, setShared } from "herdr";
import {
  action, SKINS, ICONS, skin, mode, animations, setAnimations,
  applySkin, setMode, alpha, fill, popupBox, toggle,
} from "./skins.js";
import { openBudgets, config as budgetConfig } from "./budgetstate.js";
import { fmt } from "./usagedata.js";
import { ThemePanel } from "./themepanel.js";
import { shown, setShown, turnShown } from "./env/scenery.js";
import { levelName } from "./env/inks.js";
import { VIEWS } from "./scene/index.js";
import { viewOf } from "./scene/store.js";
import { tellPicked } from "./skins.js";

const MODES = ["dark", "light", "auto"];
const ROWS = [
  ...SKINS.map((s) => ({ kind: "skin", s })),
  { kind: "mode" },
  { kind: "anim" },
  { kind: "shown", id: "scenery", name: "Scenery" },
  { kind: "shown", id: "panels", name: "Panels" },
  { kind: "view" },
  { kind: "cat" },
  { kind: "budgets" },
];
// The view of a scene seen alone, and the cat at the window.
const setView = (view) => { setShared("ascii.view", view); tellPicked(); };
const turnCat = (on = !viewOf().cat) => { setShared("ascii.cat", on); tellPicked(); };
const PREVIEW = ["claude", "gemini", "shell"];

export default class ThemePicker extends View {
  init(_props, cx) {
    this.page = "theme";
    this.themes = new ThemePanel(cx);
    this.at = Math.max(0, ROWS.findIndex((r) => r.kind === "skin" && r.s.id === skin().id));
    // What each slider shows, and its state.
    this.sliders = Object.fromEntries(ROWS.filter((r) => r.kind === "shown").map((r) => {
      const one = { seen: shown(r.id), state: SliderState.new({ min: 0, max: 100, step: 5, value: shown(r.id) }) };
      one.state.on("change", (n, cx) => {
        if (n === one.seen) return;
        this.at = ROWS.indexOf(r);
        setShown(r.id, one.seen = n);
        cx.notify();
      });
      return [r.id, one];
    }));
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
    // Only the cards on screen are drawn, and nothing tells when a list scrolls.
    cx.timer.every(60, (cx) => { if (this.page === "theme" && this.themes.scrolled()) cx.notify(); });
  }

  dismiss() { closeOverlay(props().overlay); }

  // A colour changed just before closing is still saved.
  close() {
    if (shared("ascii.picker") === props().overlay) setShared("ascii.picker", null);
    for (const one of Object.values(this.sliders)) one.state.release();
    return this.themes.editor?.flush();
  }

  // Apply row r; step: -1/+1 for ←→, 0 for Space/Enter/click.
  act(r, step = 0) {
    if (r.kind === "skin") { if (r.s.ready) applySkin(r.s); return r.s.ready; }
    if (r.kind === "mode") { const i = MODES.indexOf(mode()); setMode(MODES[(i + (step || 1) + MODES.length) % MODES.length]); return false; }
    if (r.kind === "anim") { setAnimations(step ? step > 0 : !animations()); return false; }
    if (r.kind === "shown") { if (step) setShown(r.id, shown(r.id) + step * 10); else turnShown(r.id); return false; }
    if (r.kind === "view") { setView(VIEWS[(VIEWS.indexOf(viewOf().view) + (step || 1) + VIEWS.length) % VIEWS.length]); return false; }
    if (r.kind === "cat") { turnCat(step ? step > 0 : undefined); return false; }
    if (r.kind === "budgets") { this.dismiss(); openBudgets(); return false; }
    return false;
  }

  render() {
    const t = theme(), cur = skin();
    // Changed by a key, or by another panel's button.
    for (const [id, one] of Object.entries(this.sliders)) if (shown(id) !== one.seen) one.state.set_value(one.seen = shown(id));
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
      const choice = (id, name, all, chosen, set, label = (m) => m) => line(i, id).text_color(t.foreground)
        .child(cursor(i)).child(div().w(96).flex_none().child(name))
        .child(h_flex().gap(4).children(all.map((m) => {
          const on = chosen === m;
          return div().id(`${id}-${m}`).flex_none().px(6).h(18).flex().items_center()
            .bg(on ? action(t) : alpha(t.dim, "00")).text_color(on ? t.background : action(t))
            .hover((x) => x.text_color(on ? t.background : t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); this.at = i; set(m); cx.notify(); })
            .child(label(m));
        })));
      if (r.kind === "mode") return choice("mode", "Mode", MODES, mode(), setMode, (m) => (m === "auto" ? "auto (system)" : m));
      if (r.kind === "view") return choice("view", "View", VIEWS, viewOf().view, setView).child(div().flex_1().min_w(0).truncate().text_color(t.muted).child("Tokyo Night, panels faint or hidden"));
      if (r.kind === "cat") return line(i, "cat").text_color(t.foreground)
        .child(cursor(i)).child(div().w(96).flex_none().child("Cat"))
        .child(toggle("cat-toggle", viewOf().cat, (_e, cx) => { cx.stop_propagation(); this.at = i; turnCat(); cx.notify(); }))
        .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child("at the window"));
      if (r.kind === "budgets") {
        const b = budgetConfig();
        return line(i, "budgets").text_color(t.foreground)
          .child(cursor(i)).child(div().w(96).flex_none().child("Budgets"))
          .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(b.amount ? `${fmt(b.amount)}/${b.period === "weekly" ? "week" : "day"} · warn ${b.thresholds.join("/")}%` : "off · set one per space or a default"))
          .child(div().flex_none().text_color(action(t)).child("⏎ edit"));
      }
      if (r.kind === "shown") {
        const { state } = this.sliders[r.id], round = (el, n) => el.when(cur.id === "tui", (x) => x.rounded(n));
        return line(i, r.id).text_color(t.foreground)
          .child(cursor(i)).child(div().w(96).flex_none().child(r.name))
          // A press here is the slider's alone: the row would also turn the level.
          .child(div().id(`${r.id}-slider`).flex_1().min_w(0).px(5).cursor_pointer().on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .child(Slider.new(state).child(SliderTrack.new(state).flex().items_center().w_full().h(22)
              .child(round(SliderIndicator.new(state).relative().w_full().h(4).bg(alpha(t.dim, "44")), 2)
                .range_style((el) => round(el.bg(action(t)), 2))
                .child(round(SliderThumb.new(state).size(10).bg(action(t)).ml(-5), 5))))))
          .child(div().w(80).flex_none().text_color(t.muted).child(levelName(shown(r.id))));
      }
      return line(i, "anim").text_color(t.foreground)
        .child(cursor(i)).child(div().w(96).flex_none().child("Animations"))
        .child(toggle("anim-toggle", animations(), (_e, cx) => { cx.stop_propagation(); this.at = i; setAnimations(!animations()); cx.notify(); }));
    };

    const first = { skin: 0, options: SKINS.length };
    const tab = (id, label) => div().id(`page-${id}`).flex_none().cursor_pointer().text_color(this.page === id ? t.foreground : action(t))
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
          else if ((e.key === "left" || e.key === "right") && ["mode", "anim", "shown", "view", "cat"].includes(r.kind)) this.act(r, e.key === "left" ? -1 : 1);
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
